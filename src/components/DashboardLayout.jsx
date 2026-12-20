import React, { useState, useEffect } from "react";
import {
  LayoutDashboard, IndianRupee, MessageCircle, Clock, UserSquare2,
  Users, FileText, ShieldAlert, CreditCard, UploadCloud, Library,
  X, UserCog, AlertOctagon, CheckCircle2, BookOpenCheck, Eye,
  GraduationCap, Briefcase, Calendar, BookOpen, Terminal, Sparkles,
  LogOut, Menu, PanelLeftClose, PanelLeftOpen, Loader2
} from "lucide-react";
import { collection, query, where, onSnapshot, doc, updateDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase";
import { useAuth } from "../contexts/AuthContext";
import NotificationBell from "./shared/NotificationBell";
import ThemeToggle from "./shared/ThemeToggle";
import TimetableView from "./shared/TimetableView";
import { ModalShell, StatusBadge } from "./ui";
import { formatDate, initials } from "../lib/format";
import { FEES_ENABLED } from "../lib/features";

// --- Student Imports ---
import StudentOverview from "./student/StudentOverview";
import StudentFees from "./student/StudentFees";
import StudentProfile from "./student/StudentProfile";
import StudentRecords from "./student/StudentRecords";
import StudentSyllabus from "./student/StudentSyllabus";
import StudentChat from "./chat/StudentChat";

// --- Teacher Imports ---
import TeacherOverview from "./teacher/TeacherOverview";
import TeacherAttendanceMatrix from "./teacher/TeacherAttendanceMatrix";
import TeacherDirectory from "./teacher/TeacherDirectory";
import TeacherRecords from "./teacher/TeacherRecords";
import TeacherReports from "./teacher/TeacherReports";
import TeacherProfile from "./teacher/TeacherProfile";
import TeacherInbox from "./chat/TeacherInbox";
import TeacherDailyLogs from "./teacher/TeacherDailyLogs";
import SubjectTeacherOverview from "./teacher/SubjectTeacherOverview";

// --- Specialized I.T. Faculty Imports ---
import LabPracticalTracker from "./teacher/LabPracticalTracker";
import ITGeminiAssistant from "./teacher/ITGeminiAssistant";

// --- Admin Imports ---
import AdminOverview from "./admin/AdminOverview";
import AdminFinancials from "./admin/AdminFinancials";
import AdminTimeline from "./admin/AdminTimeline";
import AdminSyllabusManager from "./admin/AdminSyllabusManager";
import AdminUserManagement from "./admin/AdminUserManagement";
import AdminTeacherOversight from "./admin/AdminTeacherOversight";
import AdminDirectory from "./admin/AdminDirectory";

// --- Alumni & Non-Teaching Imports ---
import AlumniOverview from "./alumni/AlumniOverview";
import AlumniProfile from "./alumni/AlumniProfile";
import NonTeachingOverview from "./non_teaching/NonTeachingOverview";

const TAB_TITLES = {
  overview: "Dashboard Overview",
  timetable: "Class & School Timetables",
  fees: "Fee Portal",
  chat: "Messages",
  records: "Attendance Records",
  syllabus: "E-Library & Textbooks",
  profile: "My Profile",
  attendance: "Mark Attendance",
  directory: "Student Directory",
  reports: "Monthly Reports",
  financials: "Fee Tracking",
  timeline: "Timeline Updates",
  library: "E-Library Manager",
  users: "Accounts & Settings",
  teacher_logs: "Daily Work Logs",
  teacher_oversight: "Staff Oversight & Logs",
  global_directory: "Global Student Directory",
  lab_tracker: "I.T. Lab Practical Tracker",
  it_ai_tutor: "I.T. AI Assistant"
};

// ---------------------------------------------------------------------------
// DISCIPLINARY OVERLAY (HARD-LOCK FOR STUDENTS)
// ---------------------------------------------------------------------------
function DisciplinaryOverlay({ profile }) {
  const [complaint, setComplaint] = useState(null);
  const [acknowledging, setAcknowledging] = useState(false);

  useEffect(() => {
    if (profile.role !== "student") return;

    const q = query(
      collection(db, "complaints"),
      where("studentUid", "==", profile.uid),
      where("status", "==", "unread")
    );

    const unsub = onSnapshot(q, (snap) => {
      if (!snap.empty) {
        const docs = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (a.issuedAt?.toMillis() || 0) - (b.issuedAt?.toMillis() || 0));
        setComplaint(docs[0]);
      } else {
        setComplaint(null);
      }
    }, (error) => {
      console.error("Error fetching complaints:", error);
    });

    return unsub;
  }, [profile]);

  if (!complaint) return null;

  const handleAcknowledge = async () => {
    setAcknowledging(true);
    try {
      await updateDoc(doc(db, "complaints", complaint.id), {
        status: "acknowledged",
        acknowledgedAt: serverTimestamp()
      });
    } catch (err) {
      console.error("Error acknowledging:", err);
    }
    setAcknowledging(false);
  };

  return (
    <ModalShell
      open={Boolean(complaint)}
      nonDismissible
      maxWidth="md"
      title="Official Disciplinary Notice"
      description={`Issued by ${complaint.teacherName || "Faculty"}${complaint.issuedAt ? ` • ${formatDate(complaint.issuedAt)}` : ""}`}
      icon={
        <div className="w-10 h-10 rounded-lg bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 ring-1 ring-inset ring-rose-600/20 dark:ring-rose-500/30 flex items-center justify-center">
          <AlertOctagon size={20} />
        </div>
      }
      className="border-rose-200 dark:border-rose-900/70"
      footer={
        <div className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Acknowledgement is required to continue accessing the portal.
          </p>
          <button
            type="button"
            onClick={handleAcknowledge}
            disabled={acknowledging}
            className="inline-flex items-center justify-center gap-2 h-10 px-5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white font-medium text-sm shadow-xs transition-colors shrink-0"
          >
            {acknowledging ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                Recording...
              </>
            ) : (
              <>
                I Acknowledge This Notice
                <CheckCircle2 size={16} />
              </>
            )}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <StatusBadge tone="rose" dot>
            Action Required
          </StatusBadge>
          {complaint.class && (
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {complaint.class}
            </span>
          )}
        </div>

        <div className="bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/60 rounded-lg p-4 max-h-64 overflow-y-auto scroll-thin">
          <p className="text-sm text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
            {complaint.text}
          </p>
        </div>
      </div>
    </ModalShell>
  );
}

// ---------------------------------------------------------------------------
// MAIN DASHBOARD LAYOUT
// ---------------------------------------------------------------------------
export default function DashboardLayout() {
  const { profile, logout } = useAuth();
  const [activeTab, setActiveTab] = useState("overview");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [academicYear, setAcademicYear] = useState("2026-27");

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, "school_config", "general"),
      (snap) => {
        if (snap.exists() && snap.data().academicYear) {
          setAcademicYear(snap.data().academicYear);
        }
      },
      (err) => {
        console.warn("Could not sync school config:", err?.message);
      }
    );
    return unsub;
  }, []);

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setMobileDrawerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileDrawerOpen]);

  const isClassTeacher = profile.role === "staff" && profile.classAssigned && profile.classAssigned !== "None";

  const isITTeacher = profile.role === "staff" && (
    (Array.isArray(profile.teachingAssignments) && profile.teachingAssignments.some((a) =>
      a.subject?.toLowerCase().includes("i.t.") ||
      a.subject?.toLowerCase().includes("computer") ||
      a.subject?.toLowerCase().includes("information technology")
    )) ||
    profile.email?.toLowerCase().includes("arshiya") ||
    profile.email?.toLowerCase().includes("almira") ||
    profile.name?.toLowerCase().includes("arshiya") ||
    profile.name?.toLowerCase().includes("almira")
  );

  const getNavGroups = () => {
    if (profile.role === "student") {
      return [
        {
          section: "Workspace",
          items: [
            { id: "overview", label: "Dashboard Overview", icon: LayoutDashboard },
            { id: "timetable", label: "Class Timetable", icon: Calendar },
            ...(FEES_ENABLED ? [{ id: "fees", label: "Fee Portal", icon: IndianRupee }] : []),
            { id: "chat", label: "Connect to Teacher", icon: MessageCircle },
          ],
        },
        {
          section: "Academics & Account",
          items: [
            { id: "records", label: "Attendance Records", icon: Clock },
            { id: "syllabus", label: "E-Library & Books", icon: Library },
            { id: "profile", label: "My Profile", icon: UserSquare2 },
          ],
        },
      ];
    }

    if (profile.role === "staff") {
      const workspaceItems = [
        { id: "overview", label: isClassTeacher ? "Class Dashboard" : "Staff Dashboard", icon: LayoutDashboard },
        { id: "attendance", label: isClassTeacher ? "Mark Attendance" : "Mark Attendance (Proxy)", icon: Users },
        { id: "timetable", label: "School Timetables", icon: Calendar },
        { id: "teacher_logs", label: "Daily Work Logs", icon: BookOpenCheck },
      ];

      const itItems = isITTeacher
        ? [
            { id: "lab_tracker", label: "I.T. Lab Practical Tally", icon: Terminal },
            { id: "it_ai_tutor", label: "I.T. AI Assistant", icon: Sparkles },
          ]
        : [];

      const classAndRecordsItems = isClassTeacher
        ? [
            { id: "chat", label: "Parent Messages", icon: MessageCircle },
            { id: "syllabus", label: "E-Library Reference", icon: Library },
            { id: "directory", label: "Student Directory", icon: UserSquare2 },
            { id: "reports", label: "Monthly Reports", icon: FileText },
            { id: "records", label: "Attendance Records", icon: Clock },
            { id: "profile", label: "My Profile", icon: UserSquare2 },
          ]
        : [
            { id: "records", label: "Attendance Records", icon: Clock },
            { id: "syllabus", label: "E-Library Reference", icon: Library },
            { id: "profile", label: "My Profile", icon: UserSquare2 },
          ];

      return [
        { section: "Teaching Workspace", items: workspaceItems },
        ...(itItems.length > 0 ? [{ section: "I.T. Lab & AI", items: itItems }] : []),
        { section: isClassTeacher ? "Class & Records" : "Records & Account", items: classAndRecordsItems },
      ];
    }

    if (profile.role === "admin") {
      return [
        {
          section: "Overview & Finance",
          items: [
            { id: "overview", label: "System Analytics", icon: ShieldAlert },
            { id: "attendance", label: "Class Attendance", icon: Users },
            ...(FEES_ENABLED ? [{ id: "financials", label: "Fee Tracking", icon: CreditCard }] : []),
          ],
        },
        {
          section: "Administration",
          items: [
            { id: "teacher_oversight", label: "Staff Oversight", icon: Eye },
            { id: "timetable", label: "Timetable Master", icon: Calendar },
            { id: "users", label: "Accounts & Settings", icon: UserCog },
            { id: "global_directory", label: "Global Directory", icon: Users },
          ],
        },
        {
          section: "Campus & Library",
          items: [
            { id: "timeline", label: "Timeline Updates", icon: UploadCloud },
            { id: "library", label: "E-Library Manager", icon: Library },
            { id: "syllabus", label: "E-Library View", icon: BookOpen },
          ],
        },
      ];
    }

    if (profile.role === "alumni") {
      return [
        {
          section: "Alumni Portal",
          items: [
            { id: "overview", label: "Alumni Network", icon: GraduationCap },
            { id: "profile", label: "My Profile", icon: UserSquare2 },
          ],
        },
      ];
    }

    if (profile.role === "non_teaching") {
      return [
        {
          section: "Campus Operations",
          items: [
            { id: "overview", label: "Operations Dashboard", icon: Briefcase },
            { id: "profile", label: "My Profile", icon: UserSquare2 },
          ],
        },
      ];
    }

    return [];
  };

  const navGroups = getNavGroups();

  const roleLabel =
    profile.role === "staff"
      ? isClassTeacher
        ? "Class Teacher"
        : "Subject Teacher"
      : profile.role === "non_teaching"
      ? "Operations"
      : profile.role.charAt(0).toUpperCase() + profile.role.slice(1);

  const roleContext =
    profile.role === "student"
      ? `${profile.classAssigned || "Class"} • Roll ${profile.rollNo || "—"}`
      : profile.classAssigned && profile.classAssigned !== "None"
      ? profile.classAssigned
      : profile.role === "staff"
      ? "Roaming Faculty"
      : "G.E.S. System";

  const navigateTo = (id) => {
    setActiveTab(id);
    setMobileDrawerOpen(false);
  };

  const todayFormatted = new Date().toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

  return (
    <div className="flex h-screen w-full bg-slate-50 dark:bg-slate-950 overflow-hidden transition-colors">
      <DisciplinaryOverlay profile={profile} />

      {/* DESKTOP COLLAPSIBLE ACADEMIC NAVY SIDEBAR */}
      <aside
        className={`hidden lg:flex flex-col bg-[#0c2238] dark:bg-[#060f1a] text-white border-r border-[#173554] dark:border-slate-800 border-t-[3px] border-t-gold-500 shrink-0 z-30 no-print transition-all duration-200 ${
          sidebarCollapsed ? "w-[74px]" : "w-64"
        }`}
      >
        {/* Crest & Collapse Header */}
        <div className={`h-16 flex items-center border-b border-white/10 shrink-0 ${sidebarCollapsed ? "justify-center px-2" : "justify-between px-4"}`}>
          {!sidebarCollapsed && (
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-md bg-white ring-1 ring-gold-400/50 p-1 flex items-center justify-center shrink-0">
                <img src="/image_fb2539.png" alt="GES Logo" className="w-full h-full object-contain" />
              </div>
              <div className="min-w-0">
                <h1 className="font-semibold text-[15px] text-white tracking-tight leading-none font-display truncate">
                  G.E.S. Portal
                </h1>
                <p className="text-[11px] font-medium text-gold-300/90 mt-1 truncate">
                  Session {academicYear}
                </p>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="w-8 h-8 rounded-md text-navy-200/80 hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors shrink-0"
          >
            {sidebarCollapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          </button>
        </div>

        {/* Grouped Academic Navigation */}
        <nav aria-label="Primary navigation" className="flex-1 py-4 px-2.5 space-y-5 overflow-y-auto scroll-thin">
          {navGroups.map((group) => (
            <div key={group.section} className="space-y-1">
              {!sidebarCollapsed && (
                <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.09em] text-navy-300/65">
                  {group.section}
                </p>
              )}
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    title={sidebarCollapsed ? item.label : undefined}
                    aria-current={active ? "page" : undefined}
                    className={`relative w-full flex items-center rounded-md text-[13.5px] font-medium transition-colors duration-150 ${
                      sidebarCollapsed ? "justify-center h-10 px-0" : "gap-2.5 h-9 px-2.5"
                    } ${
                      active
                        ? "bg-white/[0.12] text-white font-semibold"
                        : "text-[#c4d6e8] hover:bg-white/[0.07] hover:text-white"
                    }`}
                  >
                    {active && !sidebarCollapsed && (
                      <span
                        className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-gold-400"
                        aria-hidden="true"
                      />
                    )}
                    <Icon
                      size={16}
                      className={`shrink-0 ${
                        active ? "text-gold-400" : "text-navy-300/75"
                      }`}
                    />
                    {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Institutional ID Profile Footer Card */}
        <div className={`border-t border-white/10 shrink-0 ${sidebarCollapsed ? "p-2.5" : "p-3"}`}>
          {sidebarCollapsed ? (
            <div className="flex flex-col items-center gap-2">
              <div
                title={`${profile.name} (${roleLabel})`}
                className="w-9 h-9 rounded-md bg-white/10 ring-1 ring-gold-400/50 text-gold-200 flex items-center justify-center font-semibold text-xs"
              >
                {initials(profile.name) || "?"}
              </div>
              <button
                type="button"
                onClick={logout}
                title="Sign out"
                aria-label="Sign out"
                className="w-9 h-9 rounded-md border border-white/15 text-navy-200 hover:bg-crimson-600/30 hover:text-white hover:border-crimson-400/50 flex items-center justify-center transition-colors"
              >
                <LogOut size={15} />
              </button>
            </div>
          ) : (
            <div className="bg-white/[0.06] border border-white/10 rounded-lg p-3 space-y-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-md bg-white/10 ring-1 ring-gold-400/50 text-gold-200 flex items-center justify-center font-semibold text-xs shrink-0">
                  {initials(profile.name) || "?"}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-white truncate">
                    {profile.name}
                  </p>
                  <p className="text-[11px] text-navy-200/80 truncate">
                    {roleContext}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/10">
                <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-[0.06em] bg-gold-400/15 text-gold-300 ring-1 ring-inset ring-gold-400/30">
                  {roleLabel}
                </span>
                <button
                  type="button"
                  onClick={logout}
                  className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border border-white/15 bg-white/[0.05] hover:bg-crimson-600/35 hover:border-crimson-400/50 text-navy-100 hover:text-white text-xs font-medium transition-colors"
                >
                  <LogOut size={12} />
                  Logout
                </button>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <main className="flex-1 flex flex-col h-screen w-full overflow-hidden relative">
        {/* STICKY INSTITUTIONAL TOPBAR */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 border-t-[3px] border-t-gold-500 flex items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 shrink-0 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileDrawerOpen}
              className="lg:hidden min-h-[44px] min-w-[44px] -ml-1.5 rounded-md text-navy-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors shrink-0"
            >
              <Menu size={20} />
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  G.E.S. Academic Portal
                </span>
                <span className="hidden sm:inline text-slate-300 dark:text-slate-600" aria-hidden="true">/</span>
                <h2 className="text-base sm:text-lg font-semibold tracking-tight text-navy-900 dark:text-slate-100 font-display truncate">
                  {TAB_TITLES[activeTab] || activeTab}
                </h2>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 lg:hidden truncate">
                Gowalkot Education Society &bull; {academicYear}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden md:flex items-center gap-2 mr-1">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums px-2.5 py-1 rounded-md bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-700/80">
                {todayFormatted}
              </span>
              <StatusBadge tone="gold">{academicYear}</StatusBadge>
              <StatusBadge tone="navy" className="hidden xl:inline-flex">{roleLabel}</StatusBadge>
            </div>
            <ThemeToggle />
            <NotificationBell />
          </div>
        </header>

        {/* SCROLLABLE VIEWPORT */}
        <div className="flex-1 overflow-y-auto scroll-thin p-4 sm:p-6 lg:p-8">
          <div className="max-w-6xl mx-auto">
            {/* TIMETABLE ROUTE */}
            {activeTab === "timetable" && <TimetableView profile={profile} />}

            {/* STUDENT PORTAL */}
            {profile.role === "student" && (
              <>
                {activeTab === "overview" && <StudentOverview profile={profile} setTab={navigateTo} />}
                {FEES_ENABLED && activeTab === "fees" && <StudentFees profile={profile} />}
                {activeTab === "chat" && <StudentChat profile={profile} />}
                {activeTab === "profile" && <StudentProfile profile={profile} />}
                {activeTab === "records" && <StudentRecords profile={profile} />}
                {activeTab === "syllabus" && <StudentSyllabus profile={profile} />}
              </>
            )}

            {/* TEACHING FACULTY PORTAL */}
            {profile.role === "staff" && (
              <>
                {activeTab === "overview" && isClassTeacher && <TeacherOverview profile={profile} setTab={navigateTo} />}
                {activeTab === "overview" && !isClassTeacher && <SubjectTeacherOverview profile={profile} setTab={navigateTo} />}

                {/* Specialized I.T. Exclusive Modules */}
                {isITTeacher && activeTab === "lab_tracker" && <LabPracticalTracker profile={profile} />}
                {isITTeacher && activeTab === "it_ai_tutor" && <ITGeminiAssistant profile={profile} />}

                {activeTab === "attendance" && <TeacherAttendanceMatrix profile={profile} setTab={navigateTo} />}
                {activeTab === "teacher_logs" && <TeacherDailyLogs profile={profile} />}
                {activeTab === "syllabus" && <StudentSyllabus profile={profile} />}
                {activeTab === "profile" && <TeacherProfile profile={profile} />}

                {activeTab === "records" && <TeacherRecords profile={profile} />}
                {activeTab === "chat" && isClassTeacher && <TeacherInbox profile={profile} />}
                {activeTab === "directory" && isClassTeacher && <TeacherDirectory profile={profile} />}
                {activeTab === "reports" && isClassTeacher && <TeacherReports profile={profile} />}
              </>
            )}

            {/* ADMINISTRATION PORTAL */}
            {profile.role === "admin" && (
              <>
                {activeTab === "overview" && <AdminOverview setTab={navigateTo} />}
                {activeTab === "attendance" && <TeacherAttendanceMatrix profile={profile} setTab={navigateTo} />}
                {FEES_ENABLED && activeTab === "financials" && <AdminFinancials />}
                {activeTab === "timeline" && <AdminTimeline profile={profile} />}
                {activeTab === "library" && <AdminSyllabusManager />}
                {activeTab === "syllabus" && <StudentSyllabus profile={profile} />}
                {activeTab === "users" && <AdminUserManagement />}
                {activeTab === "teacher_oversight" && <AdminTeacherOversight profile={profile} />}
                {activeTab === "global_directory" && <AdminDirectory profile={profile} />}
              </>
            )}

            {/* ALUMNI NETWORK PORTAL */}
            {profile.role === "alumni" && (
              <>
                {activeTab === "overview" && <AlumniOverview profile={profile} setTab={navigateTo} />}
                {activeTab === "profile" && <AlumniProfile profile={profile} />}
              </>
            )}

            {/* NON-TEACHING OPERATIONS PORTAL */}
            {profile.role === "non_teaching" && (
              <>
                {activeTab === "overview" && <NonTeachingOverview profile={profile} setTab={navigateTo} />}
                {activeTab === "profile" && <TeacherProfile profile={profile} />}
              </>
            )}
          </div>
        </div>

        {/* MOBILE / TABLET SLIDE-OVER NAVIGATION DRAWER */}
        {mobileDrawerOpen && (
          <div
            className="fixed inset-0 z-50 lg:hidden flex"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation menu"
          >
            {/* Backdrop */}
            <div
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm animate-in fade-in"
              onClick={() => setMobileDrawerOpen(false)}
              aria-hidden="true"
            />

            {/* Slide-over panel (Deep Oxford Navy matching desktop chrome) */}
            <aside className="relative z-10 w-[min(20rem,85vw)] h-full bg-[#0c2238] dark:bg-[#060f1a] text-white border-r border-[#173554] dark:border-slate-800 border-t-[3px] border-t-gold-500 shadow-2xl flex flex-col">
              {/* Drawer Header */}
              <div className="h-16 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-md bg-white ring-1 ring-gold-400/50 p-1 flex items-center justify-center shrink-0">
                    <img src="/image_fb2539.png" alt="GES Logo" className="w-full h-full object-contain" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-[15px] text-white leading-none font-display">G.E.S. Portal</p>
                    <p className="text-[11px] text-gold-300/90 mt-1">Session {academicYear}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  aria-label="Close navigation menu"
                  className="min-h-[44px] min-w-[44px] rounded-md text-navy-200 hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Drawer Nav Items */}
              <nav aria-label="Mobile navigation" className="flex-1 overflow-y-auto scroll-thin p-3 space-y-5">
                {navGroups.map((group) => (
                  <div key={group.section} className="space-y-1">
                    <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.09em] text-navy-300/65">
                      {group.section}
                    </p>
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => navigateTo(item.id)}
                          aria-current={active ? "page" : undefined}
                          className={`relative w-full min-h-[44px] px-3 rounded-md flex items-center gap-3 text-sm font-medium transition-colors ${
                            active
                              ? "bg-white/[0.12] text-white font-semibold"
                              : "text-[#c4d6e8] hover:bg-white/[0.07] hover:text-white"
                          }`}
                        >
                          {active && (
                            <span
                              className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-gold-400"
                              aria-hidden="true"
                            />
                          )}
                          <Icon
                            size={18}
                            className={active ? "text-gold-400" : "text-navy-300/75"}
                          />
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </nav>

              {/* Drawer Profile Footer */}
              <div className="p-3 border-t border-white/10 space-y-3 shrink-0">
                <div className="flex items-center gap-3 px-1">
                  <div className="w-10 h-10 rounded-md bg-white/10 ring-1 ring-gold-400/50 text-gold-200 flex items-center justify-center font-semibold text-sm shrink-0">
                    {initials(profile.name) || "?"}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-white truncate">{profile.name}</p>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-[0.05em] bg-gold-400/15 text-gold-300 ring-1 ring-inset ring-gold-400/30">
                        {roleLabel}
                      </span>
                      <span className="text-[11px] text-navy-200/80 truncate">{roleContext}</span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  className="w-full min-h-[44px] px-4 rounded-md bg-crimson-600/25 hover:bg-crimson-600/40 text-rose-100 border border-crimson-400/35 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <LogOut size={16} />
                  Sign Out of Portal
                </button>
              </div>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
