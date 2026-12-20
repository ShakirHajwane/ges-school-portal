import React, { useState, useEffect, useId } from "react";
import { httpsCallable } from "firebase/functions";
import { collection, getDocs, doc, updateDoc, getDoc, setDoc, writeBatch, query, where, serverTimestamp } from "firebase/firestore";
import {
  UserCog, UploadCloud, Search, Edit, Key, FileSpreadsheet,
  CheckCircle2, Clock, Users, Briefcase, AlertCircle, Trash2, Mail,
  Settings, BookOpen, Save, CheckCheck, Check,
  ShieldCheck, Eye, ChevronDown, Loader2
} from "lucide-react";
import { functions, db, CLASSES } from "../../firebase";
import { useNotifications } from "../../contexts/NotificationContext";
import { getStudentEmail } from "../LoginScreen";
import { getSubjectsForClass, TIMETABLE_CLASSES, CROSS_CLASS_SUBJECTS } from "../../lib/timetableData";
import { formatDate, initials } from "../../lib/format";
import { PageHeader, StatusBadge, EmptyState, SkeletonCard, SkeletonTable, ModalShell } from "../ui";
import { ConfirmDialog } from "../shared/UIBits";

export default function AdminUserManagement() {
  const [tab, setTab] = useState("approvals");

  return (
    <div className="space-y-6 animate-in fade-in pb-12">
      <PageHeader
        title="Accounts &amp; School Settings"
        subtitle="Manage registration approvals, user directory, teaching allocations, bulk CSV imports, and academic session settings."
      />

      {/* Navigation Tabs */}
      <div className="bg-slate-100 dark:bg-slate-950 p-1 rounded-lg border border-slate-200/80 dark:border-slate-800 flex gap-1 overflow-x-auto scroll-thin">
        <TabButton active={tab === "approvals"} onClick={() => setTab("approvals")}>Pending Approvals</TabButton>
        <TabButton active={tab === "manage"} onClick={() => setTab("manage")}>Global Directory</TabButton>
        <TabButton active={tab === "provision"} onClick={() => setTab("provision")}>Single Add</TabButton>
        <TabButton active={tab === "bulk"} onClick={() => setTab("bulk")}>Bulk CSV</TabButton>
        <TabButton active={tab === "settings"} onClick={() => setTab("settings")}>School Settings</TabButton>
      </div>

      <div className="surface-card p-5 sm:p-6">
        {tab === "approvals" && <PendingApprovals />}
        {tab === "manage" && <ManageUsersDirectory />}
        {tab === "provision" && <SingleProvision />}
        {tab === "bulk" && <BulkCSVUpload />}
        {tab === "settings" && <SchoolGlobalSettings />}
      </div>
    </div>
  );
}

function TabButton({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`h-9 px-3.5 rounded-md text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
        active
          ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs ring-1 ring-slate-200/70 dark:ring-slate-700"
          : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
      }`}
    >
      {children}
    </button>
  );
}

// ---------------------------------------------------------------------------
// 1. Pending Approvals Component
// ---------------------------------------------------------------------------
function hasVerificationDetails(details) {
  if (!details) return false;
  return Boolean(details.passingYear || details.dob || details.phone || details.city);
}

function PendingApprovals() {
  const [pendingUsers, setPendingUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState(null);
  const [selectedUser, setSelectedUser] = useState(null);
  const [modalRole, setModalRole] = useState("alumni");
  const [refreshingModal, setRefreshingModal] = useState(false);
  const [denyTarget, setDenyTarget] = useState(null);
  const { pushToast } = useNotifications();

  const fetchPending = async () => {
    setLoading(true);
    try {
      const snap = await getDocs(collection(db, "users"));
      const rawList = snap.docs
        .map((d) => ({ uid: d.id, ...d.data() }))
        .filter((u) => u.status === "pending");

      const enriched = await Promise.all(
        rawList.map(async (u) => {
          try {
            const pSnap = await getDoc(doc(db, "alumni_profiles", u.uid));
            return { ...u, alumniDetails: pSnap.exists() ? pSnap.data() : null };
          } catch {
            return { ...u, alumniDetails: null };
          }
        })
      );

      enriched.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      setPendingUsers(enriched);
    } catch (err) {
      console.error(err);
      pushToast("Error", "Could not load pending accounts.", "error");
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchPending();
  }, []);

  const openVerificationModal = async (user) => {
    setSelectedUser(user);
    setModalRole(user.role || "alumni");
    setRefreshingModal(true);
    try {
      const pSnap = await getDoc(doc(db, "alumni_profiles", user.uid));
      if (pSnap.exists()) {
        const freshDetails = pSnap.data();
        setSelectedUser((prev) => (prev && prev.uid === user.uid ? { ...prev, alumniDetails: freshDetails } : prev));
      }
    } catch (err) {
      console.warn("Could not refresh alumni profile:", err?.message);
    } finally {
      setRefreshingModal(false);
    }
  };

  const handleApprove = async (user, newRole) => {
    setProcessingId(user.uid);
    try {
      await updateDoc(doc(db, "users", user.uid), {
        status: "active",
        role: newRole
      });

      pushToast("Approved", `${user.name} is now active as ${newRole.replace("_", " ")}.`, "success");
      if (selectedUser?.uid === user.uid) setSelectedUser(null);
      fetchPending();
    } catch {
      pushToast("Error", "Failed to approve account.", "error");
    }
    setProcessingId(null);
  };

  const confirmDenyUser = async () => {
    const user = denyTarget;
    setDenyTarget(null);
    if (!user) return;

    setProcessingId(user.uid);
    try {
      const deleteAccount = httpsCallable(functions, "adminDeleteUserAccount");
      await deleteAccount({ targetUid: user.uid });

      pushToast("Denied", "Registration request and credentials deleted.", "success");
      if (selectedUser?.uid === user.uid) setSelectedUser(null);
      fetchPending();
    } catch (err) {
      console.error(err);
      pushToast("Error", err.message || "Failed to deny and delete account.", "error");
    }
    setProcessingId(null);
  };

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {Array.from({ length: 3 }).map((_, i) => <SkeletonCard key={i} lines={2} />)}
      </div>
    );
  }

  if (pendingUsers.length === 0) {
    return (
      <EmptyState
        icon={CheckCircle2}
        title="All caught up"
        description="There are no pending account registrations waiting for administrative review."
      />
    );
  }

  const modalDetails = selectedUser?.alumniDetails || null;
  const modalHasInfo = hasVerificationDetails(modalDetails);

  return (
    <div className="space-y-5 animate-in fade-in">
      <div className="bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/60 rounded-xl p-4 flex items-start gap-3">
        <Clock className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" size={18} />
        <div>
          <h4 className="text-sm font-semibold text-amber-950 dark:text-amber-200">Action Required ({pendingUsers.length})</h4>
          <p className="text-xs text-amber-800/90 dark:text-amber-300/90 mt-0.5">
            Click any applicant card to inspect their verification details against school records before approving or denying access.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {pendingUsers.map((user) => {
          const details = user.alumniDetails;
          const infoFilled = hasVerificationDetails(details);
          const avatarUrl = details?.avatar || user.avatar;

          return (
            <div
              key={user.uid}
              onClick={() => openVerificationModal(user)}
              className="bg-slate-50/60 dark:bg-slate-950/40 border border-slate-200/80 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 rounded-xl p-4 transition-colors cursor-pointer group flex flex-col justify-between gap-3.5"
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-semibold text-xs shrink-0 overflow-hidden border border-indigo-200/60 dark:border-indigo-800">
                      {avatarUrl ? (
                        <img src={avatarUrl} alt={user.name} className="w-full h-full object-cover" />
                      ) : (
                        initials(details?.name || user.name) || "?"
                      )}
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                        {details?.name || user.name}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate flex items-center gap-1 mt-0.5">
                        <Mail size={11} className="shrink-0" /> {user.email}
                      </p>
                    </div>
                  </div>
                  <span className="p-1.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-400 group-hover:text-indigo-600 transition-colors shrink-0">
                    <Eye size={14} />
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 mt-2">
                  {infoFilled ? (
                    <StatusBadge tone="emerald">
                      {details.passingYear ? `Batch ${details.passingYear}` : "Info Submitted"}
                    </StatusBadge>
                  ) : (
                    <StatusBadge tone="amber">
                      {user.profileCompleted ? "Skipped Details" : "Awaiting Profile"}
                    </StatusBadge>
                  )}
                  <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                    Verify &rarr;
                  </span>
                </div>
              </div>

              <div onClick={(e) => e.stopPropagation()} className="pt-3 border-t border-slate-200/70 dark:border-slate-800 space-y-2">
                <div className="relative">
                  <select
                    id={`role-select-${user.uid}`}
                    aria-label={`Select approval role for ${user.name}`}
                    className="control-input h-9 pr-8 appearance-none cursor-pointer text-xs"
                    defaultValue="alumni"
                  >
                    <option value="alumni">Alumni</option>
                    <option value="non_teaching">Non-Teaching Staff</option>
                    <option value="student">Student</option>
                    <option value="staff">Teacher</option>
                  </select>
                  <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const role = document.getElementById(`role-select-${user.uid}`).value;
                      handleApprove(user, role);
                    }}
                    disabled={processingId === user.uid}
                    className="flex-[2] h-9 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg text-xs font-medium transition-colors inline-flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 size={14} /> Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => setDenyTarget(user)}
                    disabled={processingId === user.uid}
                    className="flex-1 h-9 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-900/60 disabled:opacity-50 rounded-lg text-xs font-medium transition-colors"
                  >
                    Deny
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* ALUMNI CROSS-VERIFICATION MODAL */}
      <ModalShell
        open={Boolean(selectedUser)}
        onClose={() => setSelectedUser(null)}
        maxWidth="lg"
        title={modalDetails?.name || selectedUser?.name || "Verify Applicant"}
        description={`Applied ${selectedUser?.createdAt?.toDate ? formatDate(selectedUser.createdAt.toDate()) : "Recently"}`}
        icon={
          <div className="w-10 h-10 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-semibold text-xs overflow-hidden">
            {modalDetails?.avatar || selectedUser?.avatar ? (
              <img src={modalDetails?.avatar || selectedUser?.avatar} alt={selectedUser?.name} className="w-full h-full object-cover" />
            ) : (
              initials(modalDetails?.name || selectedUser?.name) || <ShieldCheck size={18} />
            )}
          </div>
        }
        footer={
          selectedUser && (
            <div className="w-full flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative sm:w-48">
                <select
                  aria-label="Approval role"
                  value={modalRole}
                  onChange={(e) => setModalRole(e.target.value)}
                  className="control-input h-9 pr-8 appearance-none cursor-pointer text-xs"
                >
                  <option value="alumni">Approve as Alumni</option>
                  <option value="non_teaching">Non-Teaching Staff</option>
                  <option value="student">Student</option>
                  <option value="staff">Teacher</option>
                </select>
                <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              </div>
              <div className="flex gap-2 flex-1 justify-end">
                <button
                  type="button"
                  onClick={() => setDenyTarget(selectedUser)}
                  disabled={processingId === selectedUser.uid}
                  className="h-9 px-4 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900/60 disabled:opacity-50 rounded-lg text-xs font-medium transition-colors"
                >
                  Deny &amp; Delete
                </button>
                <button
                  type="button"
                  onClick={() => handleApprove(selectedUser, modalRole)}
                  disabled={processingId === selectedUser.uid}
                  className="h-9 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                >
                  <CheckCircle2 size={14} /> {processingId === selectedUser.uid ? "Processing..." : "Verify & Approve"}
                </button>
              </div>
            </div>
          )
        }
      >
        {selectedUser && (
          <div className="space-y-5">
            {refreshingModal && (
              <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400 animate-pulse">
                Refreshing submitted record...
              </p>
            )}

            {!modalHasInfo && (
              <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-800 dark:text-amber-300">
                This applicant has not filled in optional school verification fields yet. Only their registered name and email are available.
              </div>
            )}

            <div>
              <h4 className="card-label mb-2.5">School Register Details</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <VerificationField label="Full Legal Name" value={modalDetails?.name || selectedUser.name} />
                <VerificationField label="Passing Batch / Year" value={modalDetails?.passingYear ? `Class of ${modalDetails.passingYear}` : ""} highlight />
                <VerificationField label="Date of Birth" value={modalDetails?.dob ? formatDate(modalDetails.dob) : ""} />
                <VerificationField label="Phone Number" value={modalDetails?.phone} />
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800">
              <h4 className="card-label mb-2.5">Identity &amp; Location</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <VerificationField label="Registered Email" value={selectedUser.email} />
                <VerificationField label="Current City" value={modalDetails?.city} />
              </div>
            </div>

            {(modalDetails?.profession || modalDetails?.college || modalDetails?.company || modalDetails?.degree) && (
              <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800">
                <h4 className="card-label mb-2.5">Current Affiliation</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {modalDetails?.profession && <VerificationField label="Profession / Role" value={modalDetails.profession} />}
                  {(modalDetails?.college || modalDetails?.company) && (
                    <VerificationField
                      label="Institution / Company"
                      value={[modalDetails.college, modalDetails.company].filter(Boolean).join(" • ")}
                    />
                  )}
                  {modalDetails?.degree && <VerificationField label="Degree / Stream" value={modalDetails.degree} />}
                </div>
              </div>
            )}
          </div>
        )}
      </ModalShell>

      <ConfirmDialog
        open={Boolean(denyTarget)}
        title="Deny & delete registration?"
        description={
          denyTarget
            ? `Permanently delete the registration request and authentication credentials for ${denyTarget.name}?`
            : ""
        }
        confirmLabel="Delete Request"
        tone="rose"
        onCancel={() => setDenyTarget(null)}
        onConfirm={confirmDenyUser}
      />
    </div>
  );
}

function VerificationField({ label, value, highlight = false }) {
  const display = value ? String(value).trim() : "";
  return (
    <div
      className={`p-3 rounded-lg border ${
        highlight && display
          ? "bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-900/60"
          : "bg-slate-50/70 dark:bg-slate-950/50 border-slate-200/70 dark:border-slate-800"
      }`}
    >
      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">{label}</p>
      <p className={`text-xs sm:text-sm font-medium mt-0.5 truncate ${display ? "text-slate-900 dark:text-slate-100" : "text-slate-400 italic"}`}>
        {display || "Not provided"}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. Single Provisioning
// ---------------------------------------------------------------------------
function SingleProvision() {
  const baseId = useId();
  const [formData, setFormData] = useState({ name: "", email: "", password: "", role: "student", classAssigned: CLASSES[0], rollNo: "" });
  const [loading, setLoading] = useState(false);
  const { pushToast } = useNotifications();

  useEffect(() => {
    if (formData.role === "staff") {
      setFormData((prev) => ({ ...prev, classAssigned: "None" }));
    } else if (formData.role === "student") {
      setFormData((prev) => ({ ...prev, classAssigned: CLASSES[0] }));
    }
  }, [formData.role]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      let finalEmail = formData.email.trim();
      if (formData.role === "student") {
        if (!formData.rollNo) throw new Error("Roll Number required.");
        finalEmail = getStudentEmail(formData.classAssigned, formData.rollNo);
      } else if (!finalEmail) {
        throw new Error("Email address required for Staff/Admin.");
      }

      const createAcc = httpsCallable(functions, "createUserAccount");
      await createAcc({
        name: formData.name.trim(),
        email: finalEmail,
        password: formData.password,
        role: formData.role,
        classAssigned: (formData.role === "student" || formData.role === "staff") ? formData.classAssigned : null,
        rollNo: formData.role === "student" ? Number(formData.rollNo) : null,
        status: "active"
      });

      pushToast("Success", `${formData.name} provisioned.`, "success");
      setFormData({ ...formData, name: "", email: "", password: "", rollNo: "" });
    } catch (err) {
      pushToast("Error", err.message, "error");
    }
    setLoading(false);
  };

  return (
    <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-3xl animate-in fade-in">
      <div>
        <label htmlFor={`${baseId}-name`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Full Name</label>
        <input id={`${baseId}-name`} type="text" placeholder="Full Name" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} className="control-input" required />
      </div>

      <div>
        <label htmlFor={`${baseId}-role`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Account Role</label>
        <div className="relative">
          <select id={`${baseId}-role`} value={formData.role} onChange={(e) => setFormData({ ...formData, role: e.target.value })} className="control-input pr-8 appearance-none cursor-pointer">
            <option value="student">Student</option>
            <option value="staff">Teaching Staff</option>
            <option value="non_teaching">Non-Teaching Staff</option>
            <option value="alumni">Alumni</option>
            <option value="admin">Administrator</option>
          </select>
          <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
        </div>
      </div>

      {formData.role !== "student" ? (
        <div>
          <label htmlFor={`${baseId}-email`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Official Email Address</label>
          <input id={`${baseId}-email`} type="email" placeholder="Official Email Address" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} className="control-input" required />
        </div>
      ) : (
        <div>
          <label htmlFor={`${baseId}-roll`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Student Roll Number</label>
          <input id={`${baseId}-roll`} type="number" placeholder="Student Roll Number" value={formData.rollNo} onChange={(e) => setFormData({ ...formData, rollNo: e.target.value })} className="control-input tabular-nums" min="1" required />
        </div>
      )}

      {(formData.role === "student" || formData.role === "staff") && (
        <div>
          <label htmlFor={`${baseId}-class`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            {formData.role === "staff" ? "Homeroom Class" : "Assigned Class"}
          </label>
          <div className="relative">
            <select id={`${baseId}-class`} value={formData.classAssigned} onChange={(e) => setFormData({ ...formData, classAssigned: e.target.value })} className="control-input pr-8 appearance-none cursor-pointer">
              {formData.role === "staff" && <option value="None">None (Roaming Subject Teacher)</option>}
              {CLASSES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          </div>
        </div>
      )}

      <div className={formData.role === "student" || formData.role === "staff" ? "md:col-span-2" : ""}>
        <label htmlFor={`${baseId}-pass`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Temporary Password (min 8 chars)</label>
        <input id={`${baseId}-pass`} type="password" placeholder="Temporary Password (min 8 chars)" value={formData.password} onChange={(e) => setFormData({ ...formData, password: e.target.value })} className="control-input" minLength={8} required />
      </div>

      <div className="md:col-span-2 pt-1">
        <button type="submit" disabled={loading} className="btn-primary h-10 px-6">
          {loading && <Loader2 size={15} className="animate-spin" />}
          {loading ? "Provisioning..." : "Create Official Account"}
        </button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// 3. Bulk CSV Upload with Safe Chunking Engine
// ---------------------------------------------------------------------------
function BulkCSVUpload() {
  const [bulkType, setBulkType] = useState("student");
  const [csvData, setCsvData] = useState([]);
  const [processing, setProcessing] = useState(false);
  const [progressMsg, setProgressMsg] = useState("");
  const { pushToast } = useNotifications();

  useEffect(() => {
    setCsvData([]);
    setProgressMsg("");
  }, [bulkType]);

  const handleFile = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      const text = evt.target.result;
      const lines = text.split(/\r?\n/);
      if (lines.length < 2) {
        pushToast("Error", "CSV appears empty or lacks headers.", "error");
        return;
      }

      const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
      const parsed = [];

      for (let i = 1; i < lines.length; i++) {
        if (!lines[i].trim()) continue;
        const vals = lines[i].split(",");
        const obj = {};
        headers.forEach((h, idx) => { obj[h] = vals[idx] ? vals[idx].trim() : ""; });

        let isValid = false;

        if (bulkType === "student") {
          if (obj.name && obj.class && obj.rollno) {
            obj.email = getStudentEmail(obj.class, obj.rollno);
            parsed.push({
              name: obj.name,
              role: "student",
              email: obj.email,
              classAssigned: obj.class,
              rollNo: Number(obj.rollno),
              grNo: obj.grno || "",
              gender: obj.gender ? obj.gender.toLowerCase() : "",
              dob: obj.dob || "",
              status: "active"
            });
            isValid = true;
          }
        } else {
          if (obj.name && obj.email && obj.role) {
            const roleFixed = obj.role.toLowerCase().trim();
            if (["staff", "non_teaching", "admin", "alumni"].includes(roleFixed)) {
              parsed.push({
                name: obj.name,
                role: roleFixed,
                email: obj.email,
                classAssigned: roleFixed === "staff" ? "None" : null,
                rollNo: null,
                status: "active"
              });
              isValid = true;
            }
          }
        }

        if (!isValid) {
          parsed.push({ invalid: true, raw: lines[i] });
        }
      }
      setCsvData(parsed);
    };
    reader.readAsText(file);
    e.target.value = null;
  };

  const processBulk = async () => {
    const validData = csvData.filter((row) => !row.invalid);
    if (validData.length === 0) {
      pushToast("Error", "No valid rows to process.", "error");
      return;
    }

    setProcessing(true);
    setProgressMsg("Starting account generation engine...");
    try {
      const CREATE_CHUNK_SIZE = 100;
      const totalChunks = Math.ceil(validData.length / CREATE_CHUNK_SIZE);
      const bulkCreate = httpsCallable(functions, "bulkCreateUsers");

      for (let i = 0; i < validData.length; i += CREATE_CHUNK_SIZE) {
        const chunkNum = Math.floor(i / CREATE_CHUNK_SIZE) + 1;
        setProgressMsg(`Creating accounts: Batch ${chunkNum} of ${totalChunks}...`);
        const chunk = validData.slice(i, i + CREATE_CHUNK_SIZE);
        await bulkCreate({ users: chunk });
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }

      if (bulkType === "student") {
        setProgressMsg("Retrieving database map...");
        const snap = await getDocs(query(collection(db, "users"), where("role", "==", "student")));
        const userMap = {};
        snap.forEach((d) => {
          const u = d.data();
          if (u.classAssigned && u.rollNo) {
            userMap[`${u.classAssigned}-${u.rollNo}`] = d.id;
          }
        });

        const FIRESTORE_CHUNK_SIZE = 200;
        const totalSyncChunks = Math.ceil(validData.length / FIRESTORE_CHUNK_SIZE);

        for (let i = 0; i < validData.length; i += FIRESTORE_CHUNK_SIZE) {
          const chunkNum = Math.floor(i / FIRESTORE_CHUNK_SIZE) + 1;
          setProgressMsg(`Injecting profile data: Batch ${chunkNum} of ${totalSyncChunks}...`);

          const batchChunk = validData.slice(i, i + FIRESTORE_CHUNK_SIZE);
          const batch = writeBatch(db);
          let syncCount = 0;

          batchChunk.forEach((row) => {
            const uid = userMap[`${row.classAssigned}-${row.rollNo}`];
            if (uid) {
              batch.set(doc(db, "student_profiles", uid), {
                name: row.name,
                grNo: row.grNo || "",
                gender: row.gender || "",
                dob: row.dob || "",
                classAssigned: row.classAssigned,
                rollNo: row.rollNo
              }, { merge: true });

              batch.set(doc(db, "users", uid), {
                name: row.name,
                grNo: row.grNo || "",
                gender: row.gender || "",
                dob: row.dob || "",
              }, { merge: true });

              syncCount++;
            }
          });

          if (syncCount > 0) {
            await batch.commit();
          }
        }
      }

      pushToast("Operation Complete", `Successfully processed all ${validData.length} accounts.`, "success");
      setCsvData([]);
      setProgressMsg("");
    } catch (err) {
      console.error(err);
      pushToast("Error", "An error occurred during processing.", "error");
      setProgressMsg("");
    }
    setProcessing(false);
  };

  const validCount = csvData.filter((r) => !r.invalid).length;
  const invalidCount = csvData.filter((r) => r.invalid).length;

  return (
    <div className="animate-in fade-in space-y-5">
      <div className="bg-slate-100 dark:bg-slate-950 p-1 rounded-lg border border-slate-200/80 dark:border-slate-800 grid grid-cols-2 gap-1 max-w-md">
        <button
          type="button"
          onClick={() => setBulkType("student")}
          className={`h-9 px-3 rounded-md text-xs sm:text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
            bulkType === "student" ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs" : "text-slate-600 dark:text-slate-400"
          }`}
        >
          <Users size={15} /> Student Upload
        </button>
        <button
          type="button"
          onClick={() => setBulkType("staff")}
          className={`h-9 px-3 rounded-md text-xs sm:text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
            bulkType === "staff" ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs" : "text-slate-600 dark:text-slate-400"
          }`}
        >
          <Briefcase size={15} /> Staff / Admin Upload
        </button>
      </div>

      <div className="bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-900/50 rounded-xl p-4 text-xs sm:text-sm text-indigo-950 dark:text-indigo-200">
        <p className="font-semibold mb-2 flex items-center gap-2 text-indigo-700 dark:text-indigo-300">
          <FileSpreadsheet size={16} /> Required CSV Format
        </p>
        {bulkType === "student" ? (
          <div className="space-y-1.5">
            <p>
              Headers required:{" "}
              <code className="bg-white dark:bg-slate-900 px-2 py-0.5 rounded border border-indigo-200/70 dark:border-slate-700 font-mono text-xs text-indigo-700 dark:text-indigo-300">
                name, class, rollno, grno, gender, dob
              </code>
            </p>
            <p className="text-xs text-indigo-800/80 dark:text-indigo-300/80">
              Keep commas aligned. Leave empty values blank like <code className="font-mono">Name,Class,Roll,,Male,DOB</code>.
            </p>
          </div>
        ) : (
          <div className="space-y-1.5">
            <p>
              Headers required:{" "}
              <code className="bg-white dark:bg-slate-900 px-2 py-0.5 rounded border border-indigo-200/70 dark:border-slate-700 font-mono text-xs text-indigo-700 dark:text-indigo-300">
                name, email, role
              </code>
            </p>
            <p className="text-xs text-indigo-800/80 dark:text-indigo-300/80">
              Valid roles: <em className="font-medium">staff, non_teaching, admin, alumni</em>. Passwords default to <strong>khadeeja@123</strong>.
            </p>
          </div>
        )}
      </div>

      <label className="border-2 border-dashed border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-600 rounded-xl p-8 flex flex-col items-center text-center bg-slate-50/50 dark:bg-slate-950/40 relative transition-colors cursor-pointer group">
        <UploadCloud size={32} className="text-slate-400 mb-3 group-hover:text-indigo-500 transition-colors" />
        <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">Select CSV File</span>
        <span className="text-xs text-slate-500 dark:text-slate-400 mt-1">Click to browse your computer (.csv)</span>
        <input type="file" accept=".csv" onChange={handleFile} className="sr-only" />
      </label>

      {csvData.length > 0 && (
        <div className="border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden animate-in fade-in">
          <div className="p-4 border-b border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row justify-between sm:items-center gap-3 bg-slate-50/70 dark:bg-slate-950/50">
            <div>
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Data Preview</h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                <span className="text-emerald-600 dark:text-emerald-400 font-medium">{validCount} Valid</span> &bull;{" "}
                <span className={invalidCount > 0 ? "text-rose-600 dark:text-rose-400 font-medium" : ""}>{invalidCount} Invalid</span>
              </p>
            </div>

            <div className="flex flex-col sm:items-end gap-1">
              <button type="button" onClick={processBulk} disabled={processing || validCount === 0} className="btn-primary h-9 px-4 text-xs">
                {processing ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                {processing ? "Processing Data..." : "Sync Data / Create Accounts"}
              </button>
              {processing && <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">{progressMsg}</span>}
            </div>
          </div>

          <div className="overflow-auto max-h-96 scroll-thin">
            <table className="w-full text-left text-xs whitespace-nowrap border-separate border-spacing-0">
              <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-950">
                <tr className="font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  <th className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800">Status</th>
                  <th className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800">Name</th>
                  {bulkType === "student" ? (
                    <>
                      <th className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800">Class</th>
                      <th className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800">Roll</th>
                      <th className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800">G.R. No</th>
                      <th className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800">Gender</th>
                      <th className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800">DOB</th>
                      <th className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800">Auto-Email</th>
                    </>
                  ) : (
                    <>
                      <th className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800">Email</th>
                      <th className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800">Role</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {csvData.map((row, i) => (
                  <tr key={i} className={row.invalid ? "bg-rose-50/50 dark:bg-rose-950/30" : "hover:bg-slate-50/60 dark:hover:bg-slate-800/40"}>
                    <td className="px-4 py-2.5">
                      {row.invalid ? (
                        <StatusBadge tone="rose" icon={AlertCircle}>Error</StatusBadge>
                      ) : (
                        <StatusBadge tone="emerald" icon={CheckCircle2}>Valid</StatusBadge>
                      )}
                    </td>
                    {row.invalid ? (
                      <td colSpan={8} className="px-4 py-2.5 font-mono text-rose-500 truncate max-w-xs">Raw row: {row.raw}</td>
                    ) : (
                      <>
                        <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-slate-100">{row.name}</td>
                        {bulkType === "student" ? (
                          <>
                            <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{row.classAssigned}</td>
                            <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300 tabular-nums">{row.rollNo}</td>
                            <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300 tabular-nums">{row.grNo || "—"}</td>
                            <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300 capitalize">{row.gender || "—"}</td>
                            <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300 tabular-nums">{row.dob || "—"}</td>
                            <td className="px-4 py-2.5 font-mono text-indigo-600 dark:text-indigo-400">{row.email}</td>
                          </>
                        ) : (
                          <>
                            <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{row.email}</td>
                            <td className="px-4 py-2.5"><StatusBadge tone="indigo">{row.role}</StatusBadge></td>
                          </>
                        )}
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. Global Directory (Advanced Filtering, Teaching Allocations & Editing)
// ---------------------------------------------------------------------------
function ManageUsersDirectory() {
  const baseId = useId();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [filterRole, setFilterRole] = useState("all");
  const [filterClass, setFilterClass] = useState("all");
  const [sortBy, setSortBy] = useState("name_asc");

  const [editingUser, setEditingUser] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null);

  const [selectedClassesForAlloc, setSelectedClassesForAlloc] = useState(["Class 1"]);
  const [selectedSubjectForAlloc, setSelectedSubjectForAlloc] = useState("Art");

  const { pushToast } = useNotifications();

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const snap = await getDocs(collection(db, "users"));
      const activeList = snap.docs
        .map((d) => ({ uid: d.id, ...d.data() }))
        .filter((u) => u.status !== "pending");
      setUsers(activeList);
    } catch (err) {
      console.error(err);
      pushToast("Error", "Could not load directory.", "error");
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const executeConfirmedAction = async () => {
    const act = confirmAction;
    setConfirmAction(null);
    if (!act) return;

    if (act.kind === "reset") {
      try {
        const reset = httpsCallable(functions, "adminResetPassword");
        await reset({ targetUid: act.user.uid });
        pushToast("Success", "Password reset successfully.", "success");
      } catch (err) {
        pushToast("Error", err.message, "error");
      }
    } else if (act.kind === "delete") {
      try {
        const deleteAccount = httpsCallable(functions, "adminDeleteUserAccount");
        await deleteAccount({ targetUid: act.user.uid });
        pushToast("Deleted", `${act.user.name}'s account and credentials have been removed.`, "success");
        fetchUsers();
      } catch (err) {
        console.error(err);
        pushToast("Error", err.message || "Failed to delete account.", "error");
      }
    }
  };

  const openEditModal = async (u) => {
    setEditingUser({
      ...u,
      name: u.name || "",
      email: u.email || "",
      grNo: "",
      gender: "",
      dob: "",
      teachingAssignments: Array.isArray(u.teachingAssignments) ? u.teachingAssignments : []
    });

    setSelectedClassesForAlloc(["Class 1"]);
    const initialSubs = getSubjectsForClass("Class 1");
    setSelectedSubjectForAlloc(initialSubs[0] || "Art");

    if (u.role === "student") {
      try {
        const snap = await getDoc(doc(db, "student_profiles", u.uid));
        if (snap.exists()) {
          const data = snap.data();
          setEditingUser((prev) => ({
            ...prev,
            name: data.name || prev.name,
            grNo: data.grNo || "",
            gender: data.gender ? data.gender.toLowerCase() : "",
            dob: data.dob || ""
          }));
        }
      } catch (err) {
        console.error("Could not fetch student profile data", err);
      }
    }
  };

  const toggleClassSelection = (className) => {
    setSelectedClassesForAlloc((prev) => {
      if (prev.includes(className)) {
        if (prev.length === 1) return prev;
        return prev.filter((c) => c !== className);
      }
      return [...prev, className];
    });
  };

  const applyClassRangePreset = (startIdx, endIdx) => {
    setSelectedClassesForAlloc(TIMETABLE_CLASSES.slice(startIdx, endIdx + 1));
  };

  const addTeachingAllocations = () => {
    if (!selectedSubjectForAlloc) {
      pushToast("Missing Subject", "Please select a valid subject.", "error");
      return;
    }
    if (selectedClassesForAlloc.length === 0) {
      pushToast("Missing Classes", "Please select at least one class.", "error");
      return;
    }

    const currentAssignments = [...(editingUser.teachingAssignments || [])];
    let addedCount = 0;

    selectedClassesForAlloc.forEach((cls) => {
      const exists = currentAssignments.some(
        (item) => item.class === cls && item.subject.toLowerCase() === selectedSubjectForAlloc.toLowerCase()
      );
      if (!exists) {
        currentAssignments.push({
          id: `${Date.now()}-${cls.replace(/\s+/g, "")}-${Math.random().toString(36).slice(2, 6)}`,
          class: cls,
          subject: selectedSubjectForAlloc
        });
        addedCount++;
      }
    });

    if (addedCount === 0) {
      pushToast("Already Assigned", "Selected classes already have this subject assigned for this teacher.", "info");
      return;
    }

    setEditingUser((prev) => ({ ...prev, teachingAssignments: currentAssignments }));
    pushToast("Allocations Updated", `Assigned ${selectedSubjectForAlloc} to ${addedCount} class(es).`, "success");
  };

  const removeTeachingAllocation = (id) => {
    setEditingUser((prev) => ({
      ...prev,
      teachingAssignments: (prev.teachingAssignments || []).filter((item) => item.id !== id)
    }));
  };

  const handleUpdateRole = async (e) => {
    e.preventDefault();
    if (!editingUser.name.trim()) {
      return pushToast("Validation Error", "Name cannot be empty.", "error");
    }

    try {
      const updateRole = httpsCallable(functions, "adminUpdateUserRole");
      await updateRole({
        targetUid: editingUser.uid,
        role: editingUser.role,
        classAssigned: (editingUser.role === "student" || editingUser.role === "staff") ? editingUser.classAssigned : null,
        rollNo: editingUser.role === "student" ? Number(editingUser.rollNo) : null
      });

      const updatedName = editingUser.name.trim();

      if (editingUser.role === "student") {
        const payload = {
          name: updatedName,
          classAssigned: editingUser.classAssigned,
          rollNo: Number(editingUser.rollNo),
          grNo: editingUser.grNo || "",
          gender: editingUser.gender ? editingUser.gender.toLowerCase() : "",
          dob: editingUser.dob || ""
        };
        await setDoc(doc(db, "student_profiles", editingUser.uid), payload, { merge: true });
        await setDoc(doc(db, "users", editingUser.uid), payload, { merge: true });
      } else if (editingUser.role === "staff") {
        await setDoc(doc(db, "users", editingUser.uid), {
          name: updatedName,
          role: editingUser.role,
          classAssigned: editingUser.classAssigned,
          teachingAssignments: editingUser.teachingAssignments || []
        }, { merge: true });
      } else {
        await setDoc(doc(db, "users", editingUser.uid), {
          name: updatedName,
          role: editingUser.role,
          classAssigned: null
        }, { merge: true });
      }

      pushToast("Success", "User details and subject assignments updated.", "success");
      setEditingUser(null);
      fetchUsers();
    } catch (err) {
      pushToast("Error", err.message, "error");
    }
  };

  const filtered = users.filter((u) => {
    if (filterRole !== "all" && u.role !== filterRole) return false;
    if (filterClass !== "all" && u.role === "student" && u.classAssigned !== filterClass) return false;

    const s = search.toLowerCase().trim();
    if (s) {
      const matchName = (u.name || "").toLowerCase().includes(s);
      const matchEmail = (u.email || "").toLowerCase().includes(s);
      const matchRoll = String(u.rollNo || "") === s;
      const matchClass = (u.classAssigned || "").toLowerCase().includes(s);
      const matchSubject = (u.teachingAssignments || []).some(
        (a) => (a.subject || "").toLowerCase().includes(s) || (a.class || "").toLowerCase().includes(s)
      );
      if (!matchName && !matchEmail && !matchRoll && !matchClass && !matchSubject) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (sortBy === "name_asc") return (a.name || "").localeCompare(b.name || "");
    if (sortBy === "name_desc") return (b.name || "").localeCompare(a.name || "");
    if (sortBy === "roll_asc") return (a.rollNo || 0) - (b.rollNo || 0);
    if (sortBy === "roll_desc") return (b.rollNo || 0) - (a.rollNo || 0);
    return 0;
  });

  const activeClassSubjects = selectedClassesForAlloc.length > 1
    ? CROSS_CLASS_SUBJECTS
    : getSubjectsForClass(selectedClassesForAlloc[0] || "Class 1");

  return (
    <div className="animate-in fade-in space-y-5">
      <div className="flex flex-col lg:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="search"
            aria-label="Search users"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search names, email, subjects taught, or class..."
            className="control-input pl-9"
          />
        </div>

        <div className="flex flex-wrap sm:flex-nowrap gap-2.5 shrink-0">
          <div className="relative flex-1 sm:w-40">
            <select
              aria-label="Filter by role"
              value={filterRole}
              onChange={(e) => {
                setFilterRole(e.target.value);
                if (e.target.value !== "student" && e.target.value !== "all") setFilterClass("all");
              }}
              className="control-input pr-8 appearance-none cursor-pointer text-xs"
            >
              <option value="all">All Roles</option>
              <option value="student">Students</option>
              <option value="staff">Teaching Staff</option>
              <option value="non_teaching">Non-Teaching Staff</option>
              <option value="alumni">Alumni</option>
              <option value="admin">Admins</option>
            </select>
            <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          </div>

          {(filterRole === "all" || filterRole === "student") && (
            <div className="relative flex-1 sm:w-40">
              <select
                aria-label="Filter by class"
                value={filterClass}
                onChange={(e) => setFilterClass(e.target.value)}
                className="control-input pr-8 appearance-none cursor-pointer text-xs"
              >
                <option value="all">All Classes</option>
                {CLASSES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            </div>
          )}

          <div className="relative flex-1 sm:w-40">
            <select
              aria-label="Sort users"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="control-input pr-8 appearance-none cursor-pointer text-xs"
            >
              <option value="name_asc">Sort A to Z</option>
              <option value="name_desc">Sort Z to A</option>
              <option value="roll_asc">Roll (Low–High)</option>
              <option value="roll_desc">Roll (High–Low)</option>
            </select>
            <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          </div>
        </div>
      </div>

      {loading ? (
        <SkeletonTable rows={6} cols={5} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No active users found"
          description="Adjust your search term or filters to locate specific user accounts."
        />
      ) : (
        <div className="border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-auto max-h-[60vh] scroll-thin">
            <table className="w-full text-left border-separate border-spacing-0 whitespace-nowrap">
              <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-950">
                <tr className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  <th className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800">Name &amp; Contact</th>
                  <th className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800">Role</th>
                  <th className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800">Homeroom / Details</th>
                  <th className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800">Subjects &amp; Classes</th>
                  <th className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {filtered.map((u) => (
                  <tr key={u.uid} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900 dark:text-slate-100">{u.name}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                        <Mail size={11} /> {u.email || "No email on file"}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge tone="indigo">{u.role.replace("_", "-")}</StatusBadge>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                      {u.role === "staff" ? (
                        u.classAssigned === "None" ? (
                          <span className="text-slate-400 italic">Roaming Teacher</span>
                        ) : (
                          <span>Homeroom: {u.classAssigned}</span>
                        )
                      ) : (
                        `${u.classAssigned || "—"} ${u.rollNo ? `/ Roll ${u.rollNo}` : ""}`
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {u.role === "staff" && Array.isArray(u.teachingAssignments) && u.teachingAssignments.length > 0 ? (
                        <div className="flex flex-wrap gap-1 max-w-xs">
                          {u.teachingAssignments.map((a, i) => (
                            <StatusBadge key={i} tone="sky">
                              {a.class}: {a.subject}
                            </StatusBadge>
                          ))}
                        </div>
                      ) : (
                        <span className="text-slate-300 dark:text-slate-700">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(u)}
                          className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 flex items-center justify-center transition-colors"
                          title="Edit Allocations & Details"
                          aria-label={`Edit ${u.name}`}
                        >
                          <Edit size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmAction({ kind: "reset", user: u })}
                          className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-500/25 flex items-center justify-center transition-colors"
                          title="Reset Password"
                          aria-label={`Reset password for ${u.name}`}
                        >
                          <Key size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmAction({ kind: "delete", user: u })}
                          className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-500/25 flex items-center justify-center transition-colors"
                          title="Delete User"
                          aria-label={`Delete ${u.name}`}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* NATIVE DIALOG EDIT USER & TEACHING ALLOCATIONS */}
      <ModalShell
        open={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        maxWidth="lg"
        title="User Profile & Teaching Allocations"
        description="Configure access roles, classes, and assigned teaching subjects."
        footer={
          <>
            <button type="button" onClick={() => setEditingUser(null)} className="btn-secondary h-9 px-4 text-xs">
              Cancel
            </button>
            <button form={`${baseId}-edit-user-form`} type="submit" className="btn-primary h-9 px-5 text-xs">
              Save Changes
            </button>
          </>
        }
      >
        {editingUser && (
          <form id={`${baseId}-edit-user-form`} onSubmit={handleUpdateRole} className="space-y-5">
            <div>
              <label htmlFor={`${baseId}-edit-name`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Full Legal Name
              </label>
              <input
                id={`${baseId}-edit-name`}
                type="text"
                value={editingUser.name}
                onChange={(e) => setEditingUser({ ...editingUser, name: e.target.value })}
                className="control-input"
                required
              />
            </div>

            <div className="surface-subtle p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Registered Email
                </p>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate mt-0.5">
                  {editingUser.email || "No email on record"}
                </p>
              </div>
              {editingUser.email && (
                <a href={`mailto:${editingUser.email}`} className="btn-secondary h-8 px-3 text-xs shrink-0">
                  <Mail size={13} /> Send Email
                </a>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-5">
              <div>
                <label htmlFor={`${baseId}-edit-role`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  System Role
                </label>
                <div className="relative">
                  <select
                    id={`${baseId}-edit-role`}
                    value={editingUser.role}
                    onChange={(e) => {
                      const newRole = e.target.value;
                      setEditingUser({
                        ...editingUser,
                        role: newRole,
                        classAssigned: newRole === "staff" ? "None" : newRole === "student" ? CLASSES[0] : null
                      });
                    }}
                    className="control-input pr-8 appearance-none cursor-pointer"
                  >
                    <option value="student">Student</option>
                    <option value="staff">Teaching Faculty</option>
                    <option value="non_teaching">Non-Teaching Staff</option>
                    <option value="alumni">Alumni</option>
                    <option value="admin">Administrator</option>
                  </select>
                  <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                </div>
              </div>

              {(editingUser.role === "student" || editingUser.role === "staff") && (
                <div>
                  <label htmlFor={`${baseId}-edit-class`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    {editingUser.role === "staff" ? "Homeroom Class In-Charge" : "Class Assigned"}
                  </label>
                  <div className="relative">
                    <select
                      id={`${baseId}-edit-class`}
                      value={editingUser.classAssigned || (editingUser.role === "staff" ? "None" : CLASSES[0])}
                      onChange={(e) => setEditingUser({ ...editingUser, classAssigned: e.target.value })}
                      className="control-input pr-8 appearance-none cursor-pointer"
                    >
                      {editingUser.role === "staff" && <option value="None">None (Roaming Subject Teacher Only)</option>}
                      {CLASSES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  </div>
                </div>
              )}
            </div>

            {/* TEACHING SUBJECT ALLOCATIONS FOR STAFF */}
            {editingUser.role === "staff" && (
              <div className="space-y-4">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <BookOpen size={15} className="text-indigo-600 dark:text-indigo-400" /> Teaching Allocations
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Select classes below, pick the subject, and assign in bulk.
                  </p>
                </div>

                <div className="space-y-2 max-h-40 overflow-y-auto scroll-thin">
                  {(editingUser.teachingAssignments || []).length === 0 ? (
                    <div className="surface-subtle p-3.5 text-center text-xs text-slate-500 dark:text-slate-400">
                      No subject allocations assigned yet.
                    </div>
                  ) : (
                    editingUser.teachingAssignments.map((alloc) => (
                      <div key={alloc.id} className="flex items-center justify-between p-2.5 bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-900/60 rounded-lg">
                        <div className="flex items-center gap-2">
                          <StatusBadge tone="indigo">{alloc.class}</StatusBadge>
                          <span className="text-xs font-medium text-slate-900 dark:text-slate-100">{alloc.subject}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeTeachingAllocation(alloc.id)}
                          className="w-7 h-7 rounded-md flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                          title="Remove Allocation"
                          aria-label={`Remove ${alloc.class} ${alloc.subject}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 surface-subtle p-2.5">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400 mr-1">Quick Range:</span>
                  {[
                    { label: "Class 1–10", range: [0, 9] },
                    { label: "Class 6–10", range: [5, 9] },
                    { label: "Class 4–10", range: [3, 9] },
                    { label: "Primary (1–5)", range: [0, 4] },
                  ].map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => applyClassRangePreset(p.range[0], p.range[1])}
                      className="btn-secondary h-7 px-2.5 text-xs"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 surface-subtle p-3">
                  {TIMETABLE_CLASSES.map((cls) => {
                    const isChecked = selectedClassesForAlloc.includes(cls);
                    return (
                      <button
                        key={cls}
                        type="button"
                        onClick={() => toggleClassSelection(cls)}
                        className={`h-8 px-2.5 rounded-md text-xs font-medium border transition-colors flex items-center justify-between gap-1 ${
                          isChecked
                            ? "bg-indigo-600 text-white border-indigo-600"
                            : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                        }`}
                      >
                        <span className="truncate">{cls}</span>
                        <span className={`w-3.5 h-3.5 rounded flex items-center justify-center shrink-0 border ${isChecked ? "bg-white text-indigo-600 border-white" : "border-slate-300 dark:border-slate-600"}`}>
                          {isChecked && <Check size={10} strokeWidth={3} />}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
                  <div className="relative flex-1">
                    <select
                      aria-label="Subject to assign"
                      value={selectedSubjectForAlloc}
                      onChange={(e) => setSelectedSubjectForAlloc(e.target.value)}
                      className="control-input pr-8 appearance-none cursor-pointer text-xs"
                    >
                      {activeClassSubjects.map((sub) => (
                        <option key={sub} value={sub}>{sub}</option>
                      ))}
                    </select>
                    <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  </div>

                  <button type="button" onClick={addTeachingAllocations} className="btn-primary h-10 px-4 text-xs shrink-0">
                    <CheckCheck size={15} /> Assign to {selectedClassesForAlloc.length} Class(es)
                  </button>
                </div>
              </div>
            )}

            {/* Student Demographics Form */}
            {editingUser.role === "student" && (
              <div className="space-y-3">
                <h4 className="card-label flex items-center gap-1.5">
                  <Briefcase size={13} className="text-indigo-500" /> Official Academic Records
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor={`${baseId}-edit-roll`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Roll Number</label>
                    <input id={`${baseId}-edit-roll`} type="number" value={editingUser.rollNo || ""} onChange={(e) => setEditingUser({ ...editingUser, rollNo: e.target.value })} className="control-input tabular-nums" required />
                  </div>
                  <div>
                    <label htmlFor={`${baseId}-edit-gr`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">G.R. Number</label>
                    <input id={`${baseId}-edit-gr`} type="text" placeholder="Optional" value={editingUser.grNo || ""} onChange={(e) => setEditingUser({ ...editingUser, grNo: e.target.value })} className="control-input tabular-nums" />
                  </div>
                  <div>
                    <label htmlFor={`${baseId}-edit-gender`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Gender</label>
                    <div className="relative">
                      <select id={`${baseId}-edit-gender`} value={editingUser.gender || ""} onChange={(e) => setEditingUser({ ...editingUser, gender: e.target.value })} className="control-input pr-8 appearance-none cursor-pointer">
                        <option value="" disabled>Select Gender</option>
                        <option value="male">Male</option>
                        <option value="female">Female</option>
                      </select>
                      <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    </div>
                  </div>
                  <div>
                    <label htmlFor={`${baseId}-edit-dob`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Date of Birth</label>
                    <input id={`${baseId}-edit-dob`} type="date" value={editingUser.dob || ""} onChange={(e) => setEditingUser({ ...editingUser, dob: e.target.value })} className="control-input" />
                  </div>
                </div>
              </div>
            )}
          </form>
        )}
      </ModalShell>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction?.kind === "reset" ? "Reset user password?" : "Delete user account?"}
        description={
          confirmAction?.kind === "reset"
            ? `Reset ${confirmAction.user.name}'s password to 'khadeeja@123'?`
            : confirmAction
            ? `Permanently delete the account, credentials, and profile data for ${confirmAction.user.name}?`
            : ""
        }
        confirmLabel={confirmAction?.kind === "reset" ? "Reset Password" : "Delete Account"}
        tone={confirmAction?.kind === "reset" ? "indigo" : "rose"}
        onCancel={() => setConfirmAction(null)}
        onConfirm={executeConfirmedAction}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// 5. School Global Settings Component
// ---------------------------------------------------------------------------
function SchoolGlobalSettings() {
  const baseId = useId();
  const { pushToast } = useNotifications();
  const [config, setConfig] = useState({
    academicYear: "2026-27",
    termLabel: "Term 1",
    schoolName: "Gowalkot Education Society",
    supportEmail: "office@ges.edu"
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const snap = await getDoc(doc(db, "school_config", "general"));
        if (snap.exists()) {
          setConfig((prev) => ({ ...prev, ...snap.data() }));
        }
      } catch (err) {
        console.error("Failed to load school config:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchConfig();
  }, []);

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    if (!config.academicYear.trim()) {
      pushToast("Validation Error", "Academic Year cannot be empty.", "error");
      return;
    }

    setSaving(true);
    try {
      await setDoc(doc(db, "school_config", "general"), {
        ...config,
        academicYear: config.academicYear.trim(),
        termLabel: config.termLabel.trim(),
        updatedAt: serverTimestamp()
      }, { merge: true });

      pushToast("Settings Saved", `Active Academic Year updated to ${config.academicYear}.`, "success");
    } catch (err) {
      console.error(err);
      pushToast("Error", "Could not save school settings.", "error");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <SkeletonCard lines={4} />;
  }

  return (
    <div className="space-y-5 max-w-3xl animate-in fade-in">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 rounded-lg ring-1 ring-inset ring-indigo-600/20 dark:ring-indigo-400/20 flex items-center justify-center shrink-0">
          <Settings size={18} />
        </div>
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">System Configuration &amp; Academic Constants</h3>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Update academic years, active terms, and institutional metadata across all portals.
          </p>
        </div>
      </div>

      <form onSubmit={handleSaveConfig} className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label htmlFor={`${baseId}-year`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Active Academic Year
          </label>
          <input
            id={`${baseId}-year`}
            type="text"
            placeholder="e.g. 2026-27 or 2027-28"
            value={config.academicYear}
            onChange={(e) => setConfig({ ...config, academicYear: e.target.value })}
            className="control-input tabular-nums"
            required
          />
        </div>

        <div>
          <label htmlFor={`${baseId}-term`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Current Academic Term
          </label>
          <input
            id={`${baseId}-term`}
            type="text"
            placeholder="e.g. Term 1"
            value={config.termLabel}
            onChange={(e) => setConfig({ ...config, termLabel: e.target.value })}
            className="control-input"
            required
          />
        </div>

        <div>
          <label htmlFor={`${baseId}-school`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Official Institution Title
          </label>
          <input
            id={`${baseId}-school`}
            type="text"
            value={config.schoolName}
            onChange={(e) => setConfig({ ...config, schoolName: e.target.value })}
            className="control-input"
            required
          />
        </div>

        <div>
          <label htmlFor={`${baseId}-support`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Contact / Support Email
          </label>
          <input
            id={`${baseId}-support`}
            type="email"
            value={config.supportEmail}
            onChange={(e) => setConfig({ ...config, supportEmail: e.target.value })}
            className="control-input"
            required
          />
        </div>

        <div className="md:col-span-2 pt-2">
          <button type="submit" disabled={saving} className="btn-primary h-10 px-5">
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
            {saving ? "Updating..." : "Save Configuration"}
          </button>
        </div>
      </form>
    </div>
  );
}
