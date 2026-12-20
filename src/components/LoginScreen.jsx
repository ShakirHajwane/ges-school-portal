import React, { useState, useEffect, useId, useRef } from "react";
import {
  ChevronDown, Eye, EyeOff, Mail, Lock, ArrowLeft, CheckCircle2,
  Users, Hash, UserPlus, User, GraduationCap, Briefcase,
  ShieldCheck, AlertCircle, ArrowRight, Loader2, Calendar
} from "lucide-react";
import {
  signInWithEmailAndPassword,
  signOut,
  createUserWithEmailAndPassword,
  setPersistence,
  browserSessionPersistence
} from "firebase/auth";
import { doc, getDoc, setDoc, serverTimestamp, onSnapshot } from "firebase/firestore";
import { auth, db, CLASSES } from "../firebase";
import { useAuth } from "../contexts/AuthContext";
import ThemeToggle from "./shared/ThemeToggle";

/**
 * Deterministically constructs a unique, internal email for students based on their
 * class and roll number. Bypasses the need for unauthenticated database lookups.
 */
export function getStudentEmail(classAssigned, rollNo) {
  const cleanClass = String(classAssigned).toLowerCase().replace(/[^a-z0-9]/g, "");
  return `student.${cleanClass}.r${rollNo}@ges.edu`;
}

const PORTALS = [
  { id: "student", label: "Student", icon: Users },
  { id: "staff", label: "Staff", icon: Briefcase },
  { id: "alumni", label: "Alumni", icon: GraduationCap },
];

export default function LoginScreen() {
  const { resetPassword } = useAuth();
  const baseId = useId();
  const rollInputRef = useRef(null);
  const emailInputRef = useRef(null);
  const passwordInputRef = useRef(null);
  const regNameInputRef = useRef(null);

  // Portal Selection: 'student' | 'staff' | 'alumni'
  const [portalType, setPortalType] = useState("student");

  // View Action: 'login' | 'register' | 'reset'
  const [authAction, setAuthAction] = useState("login");

  // Authentication Fields
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Student Portal Specifics
  const [selectedClass, setSelectedClass] = useState(CLASSES[0]);
  const [rollNo, setRollNo] = useState("");

  // Alumni Registration Specifics
  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regConfirm, setRegConfirm] = useState("");

  // Interactive UI States
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [authError, setAuthError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [academicYear, setAcademicYear] = useState("2026-27");

  // Real-time school configuration sync with resilient error callback
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, "school_config", "general"),
      (snap) => {
        if (snap.exists() && snap.data().academicYear) {
          setAcademicYear(snap.data().academicYear);
        }
      },
      (error) => {
        console.warn("Could not sync academic year on login:", error.message);
      }
    );
    return () => unsub();
  }, []);

  const clearFieldError = (key) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const switchPortal = (type) => {
    setPortalType(type);
    setAuthAction("login");
    setAuthError(null);
    setFieldErrors({});
    setResetSent(false);
    setShowPassword(false);
  };

  const getTargetEmail = () => {
    if (portalType === "student") {
      if (!rollNo.trim() || Number(rollNo) < 1) throw new Error("Please enter a valid Roll Number.");
      return getStudentEmail(selectedClass, rollNo.trim());
    }
    if (!email.trim()) throw new Error("Please enter your official email address.");
    return email.trim();
  };

  const validateLoginFields = () => {
    const errs = {};
    if (portalType === "student") {
      if (!rollNo.trim() || !/^\d+$/.test(rollNo.trim()) || Number(rollNo) < 1) {
        errs.rollNo = "Enter a valid roll number (1 or higher).";
      }
    } else if (!email.trim()) {
      errs.email = "Enter your registered email address.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errs.email = "Enter a valid email format.";
    }

    if (!password) {
      errs.password = "Enter your account password.";
    }

    setFieldErrors(errs);
    if (errs.rollNo) rollInputRef.current?.focus();
    else if (errs.email) emailInputRef.current?.focus();
    else if (errs.password) passwordInputRef.current?.focus();

    return Object.keys(errs).length === 0;
  };

  /**
   * Enforces strict role-to-portal routing:
   *  - Students can ONLY log in via Student Portal
   *  - Staff, Admins, & Operations can ONLY log in via Staff Portal
   *  - Alumni can ONLY log in via Alumni Portal
   */
  const submitLogin = async (e) => {
    e.preventDefault();
    setAuthError(null);
    if (!validateLoginFields()) return;

    setSubmitting(true);
    try {
      const targetEmail = getTargetEmail();

      // Bind session to the active browser tab
      await setPersistence(auth, browserSessionPersistence);
      const userCred = await signInWithEmailAndPassword(auth, targetEmail, password);

      // Verify role integrity before granting access
      const userSnap = await getDoc(doc(db, "users", userCred.user.uid));
      if (!userSnap.exists()) {
        await signOut(auth);
        throw new Error("No database profile found for this user. Please contact administration.");
      }

      const userData = userSnap.data();
      const userRole = userData.role;

      if (portalType === "student" && userRole !== "student") {
        await signOut(auth);
        throw new Error("This is a faculty/alumni account. Please log in via the Staff or Alumni Portal.");
      }

      if (portalType === "staff" && !["staff", "admin", "non_teaching"].includes(userRole)) {
        await signOut(auth);
        throw new Error("Access denied. Registered alumni must sign in through the Alumni Network portal.");
      }

      if (portalType === "alumni" && userRole !== "alumni") {
        await signOut(auth);
        throw new Error("Staff, Admin, and Student accounts cannot log in via the Alumni Portal. Please use the Staff or Student section.");
      }

      // Role check passed — AuthContext listener takes over navigation
    } catch (err) {
      const messages = {
        "auth/invalid-credential": "The credentials entered do not match our institutional records.",
        "auth/invalid-email": "Please provide a valid email format.",
        "auth/user-disabled": "This account has been deactivated. Please contact the school office.",
        "auth/too-many-requests": "Too many failed attempts. Please wait a moment and try again.",
      };
      setAuthError(messages[err.code] || err.message || "Authentication failed. Check your credentials.");
    } finally {
      setSubmitting(false);
    }
  };

  const submitReset = async (e) => {
    e.preventDefault();
    setAuthError(null);
    const errs = {};
    if (portalType === "student") {
      if (!rollNo.trim() || Number(rollNo) < 1) errs.rollNo = "Enter a valid roll number.";
    } else if (!email.trim()) {
      errs.email = "Enter your registered email address.";
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setSubmitting(true);
    try {
      const targetEmail = getTargetEmail();
      const result = await resetPassword(targetEmail);
      if (result.success) {
        setResetSent(true);
      } else {
        setAuthError(result.message);
      }
    } catch (err) {
      setAuthError(err.message || "Could not verify your details. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const submitRegister = async (e) => {
    e.preventDefault();
    setAuthError(null);
    const errs = {};
    if (!regName.trim()) errs.regName = "Full legal name is required.";
    if (!regEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(regEmail.trim())) {
      errs.regEmail = "Enter a valid email address.";
    }
    if (regPassword.length < 8) {
      errs.regPassword = "Password must be at least 8 characters long.";
    }
    if (regPassword !== regConfirm) {
      errs.regConfirm = "Passwords do not match.";
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      if (errs.regName) regNameInputRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      await setPersistence(auth, browserSessionPersistence);
      const userCredential = await createUserWithEmailAndPassword(auth, regEmail.trim(), regPassword);
      const user = userCredential.user;

      // Lock new public registrations to alumni status under pending administrative review
      await setDoc(doc(db, "users", user.uid), {
        name: regName.trim(),
        email: regEmail.trim(),
        role: "alumni",
        status: "pending",
        profileCompleted: false,
        createdAt: serverTimestamp()
      });
    } catch (err) {
      if (err.code === "auth/email-already-in-use") {
        setAuthError("An account with this email address is already registered.");
      } else {
        setAuthError(err.message || "Registration failed. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-slate-50 dark:bg-slate-950 flex flex-col justify-center p-4 sm:p-6 lg:p-10 relative transition-colors">
      {/* Top-right theme override control (stacked above card on mobile/tablet, fixed corner on desktop) */}
      <div className="w-full max-w-5xl mx-auto flex justify-end mb-3 lg:w-auto lg:fixed lg:top-4 lg:right-4 lg:mb-0 z-20">
        <ThemeToggle />
      </div>

      <div className="w-full max-w-5xl mx-auto bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 border-t-[3px] border-t-gold-500 shadow-ledger overflow-hidden grid grid-cols-1 lg:grid-cols-12 relative z-10">
        {/* LEFT COLUMN: Institutional Branding Panel */}
        <div className="lg:col-span-5 bg-gradient-to-b from-[#0c2238] via-[#102d4a] to-[#081728] text-white p-6 sm:p-8 lg:p-10 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-[#1a3a5c] relative overflow-hidden">
          <div className="absolute inset-0 bg-academic-pattern opacity-80 pointer-events-none" />
          <div className="absolute -right-24 -bottom-24 w-72 h-72 rounded-full bg-gold-500/[0.06] blur-2xl pointer-events-none" />

          <div className="relative z-10 space-y-6">
            <div className="flex items-center gap-3.5">
              <div className="w-14 h-14 bg-white rounded-lg p-1.5 flex items-center justify-center ring-2 ring-gold-400/50 shadow-sm shrink-0">
                <img src="/image_fb2539.png" alt="G.E.S. Logo" className="w-full h-full object-contain" />
              </div>
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-white font-display leading-tight">
                  Gowalkot Education Society
                </h1>
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-gold-300 mt-1 truncate">
                  Official Academic Portal
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-gold-400/15 text-gold-200 ring-1 ring-inset ring-gold-400/35">
                <Calendar size={12} className="shrink-0 text-gold-300" aria-hidden="true" />
                Academic Session {academicYear}
              </span>
              <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-white font-display leading-snug">
                School Management &amp; Student Information System
              </h2>
              <p className="text-xs sm:text-sm text-navy-200/85 leading-relaxed hidden sm:block">
                Centralized institutional portal for daily attendance registers, class timetables, academic logs, curriculum library, and campus communications.
              </p>
            </div>
          </div>

          <div className="relative z-10 mt-8 pt-5 border-t border-white/15 hidden lg:block space-y-2.5">
            <div className="flex items-center gap-2.5 text-xs text-navy-100/90">
              <ShieldCheck size={15} className="text-gold-400 shrink-0" />
              <span>Role-verified access for Students, Faculty, Admin &amp; Alumni</span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-navy-200/75 pt-1">
              <span>Chiplun, Maharashtra</span>
              <span className="uppercase tracking-[0.06em] font-semibold text-gold-300/90">Est. G.E.S.</span>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Sign-In / Registration / Recovery Card */}
        <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 bg-white dark:bg-slate-900 flex flex-col justify-center">
          {/* Segmented Portal Switcher */}
          {authAction !== "reset" && (
            <div
              role="tablist"
              aria-label="Select portal type"
              className="bg-slate-100 dark:bg-slate-950 p-1 rounded-md border border-slate-200 dark:border-slate-800 grid grid-cols-3 gap-1 mb-6"
            >
              {PORTALS.map((portal) => {
                const Icon = portal.icon;
                const active = portalType === portal.id;
                return (
                  <button
                    key={portal.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => switchPortal(portal.id)}
                    className={`min-h-[44px] sm:min-h-[36px] h-11 sm:h-9 px-3 rounded text-xs sm:text-sm font-semibold transition-[background-color,box-shadow] duration-150 flex items-center justify-center gap-2 ${
                      active
                        ? "bg-navy-700 dark:bg-navy-500 text-white shadow-xs"
                        : "text-slate-600 dark:text-slate-400 hover:text-navy-900 dark:hover:text-slate-100"
                    }`}
                  >
                    <Icon size={15} className={active ? "text-gold-300" : ""} />
                    <span>{portal.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Context Header */}
          <div className="mb-5">
            <h3 className="text-xl sm:text-[1.4rem] font-semibold tracking-tight text-navy-900 dark:text-slate-100 font-display">
              {authAction === "reset" && "Reset Account Password"}
              {authAction !== "reset" && portalType === "student" && "Student Academic Sign-In"}
              {authAction !== "reset" && portalType === "staff" && "Faculty & Administrative Sign-In"}
              {authAction !== "reset" && portalType === "alumni" && (authAction === "register" ? "Alumni Network Registration" : "Alumni Sign-In")}
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              {authAction === "reset" && "Verify your account details below to receive a password reset link."}
              {authAction !== "reset" && portalType === "student" && "Select your enrolled class and enter your roll number to sign in."}
              {authAction !== "reset" && portalType === "staff" && "Gateway for teachers, administrators, and campus operations staff."}
              {authAction !== "reset" && portalType === "alumni" && (
                authAction === "register"
                  ? "Submit a verification request to join the G.E.S. Alumni Network."
                  : "Access the alumni directory, career posts, and campus updates."
              )}
            </p>
          </div>

          {/* Alumni Sub-tab Selector */}
          {portalType === "alumni" && authAction !== "reset" && (
            <div className="flex gap-4 border-b border-slate-200 dark:border-slate-800 mb-5">
              <button
                type="button"
                onClick={() => { setAuthAction("login"); setAuthError(null); setFieldErrors({}); }}
                className={`pb-2.5 text-sm font-medium transition-colors border-b-2 -mb-px ${
                  authAction === "login"
                    ? "border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400"
                    : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => { setAuthAction("register"); setAuthError(null); setFieldErrors({}); }}
                className={`pb-2.5 text-sm font-medium transition-colors border-b-2 -mb-px ${
                  authAction === "register"
                    ? "border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400"
                    : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                New Registration
              </button>
            </div>
          )}

          {/* Error Banner */}
          {authError && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 flex items-start gap-2.5 text-rose-700 dark:text-rose-300 text-xs sm:text-sm"
            >
              <AlertCircle size={16} className="text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="leading-snug font-medium">{authError}</div>
            </div>
          )}

          {/* MODE 1: LOGIN */}
          {authAction === "login" && (
            <form onSubmit={submitLogin} className="space-y-4" noValidate>
              {portalType === "student" ? (
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3.5">
                  <div className="sm:col-span-3">
                    <label htmlFor={`${baseId}-class`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Assigned Class
                    </label>
                    <div className="relative">
                      <Users size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                      <select
                        id={`${baseId}-class`}
                        name="assignedClass"
                        value={selectedClass}
                        onChange={(e) => setSelectedClass(e.target.value)}
                        className="control-input pl-9 pr-8 appearance-none cursor-pointer"
                      >
                        {CLASSES.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                      <ChevronDown size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <label htmlFor={`${baseId}-roll`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Roll Number
                    </label>
                    <Field
                      id={`${baseId}-roll`}
                      name="rollNo"
                      inputRef={rollInputRef}
                      icon={Hash}
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoComplete="off"
                      placeholder="e.g. 14"
                      value={rollNo}
                      onChange={(val) => {
                        setRollNo(val.replace(/[^0-9]/g, ""));
                        clearFieldError("rollNo");
                      }}
                      error={fieldErrors.rollNo}
                      required
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label htmlFor={`${baseId}-email`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    {portalType === "staff" ? "Official Staff Email" : "Registered Alumni Email"}
                  </label>
                  <Field
                    id={`${baseId}-email`}
                    name="email"
                    inputRef={emailInputRef}
                    icon={Mail}
                    type="email"
                    placeholder={portalType === "staff" ? "name@ges.edu" : "yourname@example.com"}
                    value={email}
                    onChange={(val) => {
                      setEmail(val);
                      clearFieldError("email");
                    }}
                    autoComplete="username"
                    spellCheck={false}
                    autoCorrect="off"
                    autoCapitalize="none"
                    error={fieldErrors.email}
                    required
                  />
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor={`${baseId}-password`} className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => { setAuthError(null); setFieldErrors({}); setAuthAction("reset"); }}
                    className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Field
                    id={`${baseId}-password`}
                    name="password"
                    inputRef={passwordInputRef}
                    icon={Lock}
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter your password"
                    value={password}
                    onChange={(val) => {
                      setPassword(val);
                      clearFieldError("password");
                    }}
                    autoComplete="current-password"
                    error={fieldErrors.password}
                    rightSlot={
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-pressed={showPassword}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="w-8 h-8 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    }
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="btn-primary w-full h-10 mt-2"
              >
                {submitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Verifying Credentials...
                  </>
                ) : (
                  <>
                    Sign In to Portal
                    <ArrowRight size={16} />
                  </>
                )}
              </button>
            </form>
          )}

          {/* MODE 2: ALUMNI REGISTRATION */}
          {authAction === "register" && portalType === "alumni" && (
            <form onSubmit={submitRegister} className="space-y-4 animate-in fade-in" noValidate>
              <div className="bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200/70 dark:border-indigo-900/60 rounded-lg p-3 text-xs text-indigo-800 dark:text-indigo-200 leading-relaxed">
                Current student and staff accounts are provisioned internally. Public registration is reserved for graduated G.E.S. alumni.
              </div>

              <div>
                <label htmlFor={`${baseId}-reg-name`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Full Legal Name
                </label>
                <Field
                  id={`${baseId}-reg-name`}
                  name="name"
                  inputRef={regNameInputRef}
                  icon={User}
                  type="text"
                  autoComplete="name"
                  placeholder="Your full name"
                  value={regName}
                  onChange={(val) => {
                    setRegName(val);
                    clearFieldError("regName");
                  }}
                  error={fieldErrors.regName}
                  required
                />
              </div>

              <div>
                <label htmlFor={`${baseId}-reg-email`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Primary Email Address
                </label>
                <Field
                  id={`${baseId}-reg-email`}
                  name="regEmail"
                  icon={Mail}
                  type="email"
                  autoComplete="username"
                  spellCheck={false}
                  autoCorrect="off"
                  autoCapitalize="none"
                  placeholder="name@domain.com"
                  value={regEmail}
                  onChange={(val) => {
                    setRegEmail(val);
                    clearFieldError("regEmail");
                  }}
                  error={fieldErrors.regEmail}
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor={`${baseId}-reg-pass`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Password (min 8 chars)
                  </label>
                  <Field
                    id={`${baseId}-reg-pass`}
                    name="newPassword"
                    icon={Lock}
                    type="password"
                    autoComplete="new-password"
                    placeholder="••••••••"
                    value={regPassword}
                    onChange={(val) => {
                      setRegPassword(val);
                      clearFieldError("regPassword");
                    }}
                    error={fieldErrors.regPassword}
                    required
                  />
                </div>
                <div>
                  <label htmlFor={`${baseId}-reg-confirm`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Confirm Password
                  </label>
                  <Field
                    id={`${baseId}-reg-confirm`}
                    name="confirmPassword"
                    icon={CheckCircle2}
                    type="password"
                    autoComplete="new-password"
                    placeholder="••••••••"
                    value={regConfirm}
                    onChange={(val) => {
                      setRegConfirm(val);
                      clearFieldError("regConfirm");
                    }}
                    error={fieldErrors.regConfirm}
                    required
                  />
                </div>
              </div>

              <button type="submit" disabled={submitting} className="btn-primary w-full h-10 mt-2">
                {submitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Submitting Request...
                  </>
                ) : (
                  <>
                    Submit Alumni Request
                    <UserPlus size={16} />
                  </>
                )}
              </button>
            </form>
          )}

          {/* MODE 3: PASSWORD RESET RECOVERY */}
          {authAction === "reset" && (
            <form onSubmit={submitReset} className="space-y-4 animate-in fade-in" noValidate>
              <button
                type="button"
                onClick={() => { setAuthAction("login"); setResetSent(false); setAuthError(null); setFieldErrors({}); }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <ArrowLeft size={14} /> Return to sign in
              </button>

              {resetSent ? (
                <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 rounded-xl p-6 text-center space-y-2">
                  <CheckCircle2 size={28} className="text-emerald-600 dark:text-emerald-400 mx-auto" />
                  <h4 className="text-sm font-semibold text-emerald-800 dark:text-emerald-200">Recovery Link Dispatched</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Password reset instructions have been forwarded to the registered email address.
                  </p>
                </div>
              ) : (
                <>
                  {portalType === "student" ? (
                    <div className="grid grid-cols-1 sm:grid-cols-5 gap-3.5">
                      <div className="sm:col-span-3">
                        <label htmlFor={`${baseId}-reset-class`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          Assigned Class
                        </label>
                        <div className="relative">
                          <select
                            id={`${baseId}-reset-class`}
                            value={selectedClass}
                            onChange={(e) => setSelectedClass(e.target.value)}
                            className="control-input pr-8 appearance-none cursor-pointer"
                          >
                            {CLASSES.map((c) => <option key={c} value={c}>{c}</option>)}
                          </select>
                          <ChevronDown size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                        </div>
                      </div>
                      <div className="sm:col-span-2">
                        <label htmlFor={`${baseId}-reset-roll`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                          Roll Number
                        </label>
                        <Field
                          id={`${baseId}-reset-roll`}
                          icon={Hash}
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          placeholder="Roll"
                          value={rollNo}
                          onChange={(val) => {
                            setRollNo(val.replace(/[^0-9]/g, ""));
                            clearFieldError("rollNo");
                          }}
                          error={fieldErrors.rollNo}
                          required
                        />
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label htmlFor={`${baseId}-reset-email`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Account Email
                      </label>
                      <Field
                        id={`${baseId}-reset-email`}
                        icon={Mail}
                        type="email"
                        placeholder="name@domain.com"
                        value={email}
                        onChange={(val) => {
                          setEmail(val);
                          clearFieldError("email");
                        }}
                        autoComplete="username"
                        spellCheck={false}
                        autoCorrect="off"
                        autoCapitalize="none"
                        error={fieldErrors.email}
                        required
                      />
                    </div>
                  )}

                  <button type="submit" disabled={submitting} className="btn-primary w-full h-10 mt-2">
                    {submitting ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        Sending Reset Link...
                      </>
                    ) : (
                      "Send Password Reset Link"
                    )}
                  </button>
                </>
              )}
            </form>
          )}

          {/* Footer Metadata */}
          <div className="mt-6 pt-5 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-xs text-slate-400 dark:text-slate-500">
            <span>Gowalkot Education Society</span>
            <span className="lg:hidden">Chiplun, Maharashtra</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Accessible form input wrapper with leading icon, optional trailing control, and inline error text.
 */
function Field({ id, icon: Icon, value, onChange, error, rightSlot, inputRef, ...props }) {
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className="w-full">
      <div className="relative w-full">
        <Icon size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 pointer-events-none" />
        <input
          {...props}
          ref={inputRef}
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={errorId}
          className={`control-input pl-9 ${rightSlot ? "pr-10" : "pr-3.5"} ${
            error ? "border-rose-500 dark:border-rose-500 focus-visible:ring-rose-500" : ""
          }`}
        />
        {rightSlot && (
          <div className="absolute right-1 top-1/2 -translate-y-1/2">
            {rightSlot}
          </div>
        )}
      </div>
      {error && (
        <p id={errorId} className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}
    </div>
  );
}
