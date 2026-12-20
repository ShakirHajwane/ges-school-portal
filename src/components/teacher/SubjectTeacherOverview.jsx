import React, { useEffect, useState } from "react";
import {
  collection,
  query,
  where,
  onSnapshot,
  doc,
  updateDoc,
  addDoc,
  serverTimestamp,
  orderBy,
  limit,
  getDoc,
} from "firebase/firestore";
import {
  BookOpenCheck,
  ChevronRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  XCircle,
  Users,
  BookMarked,
  Megaphone,
  Plus,
  ArrowUpRight,
  GraduationCap,
  MapPin,
  Library,
  AlertTriangle,
  Send,
  LogOut,
  ArrowRightLeft,
  Calendar,
} from "lucide-react";
import { db } from "../../firebase";
import {
  PageHeader,
  StatCard,
  StatusBadge,
  EmptyState,
  SkeletonBlock,
  SkeletonCard,
  ModalShell,
} from "../ui";
import { useNotifications } from "../../contexts/NotificationContext";
import { getTimeGreeting, getFirstName, formatDate, formatRelativeTime } from "../../lib/format";
import { getLocalDateStr } from "../../lib/proxyEngine";

const ABSENCE_QUICK_REASONS = [
  "Medical Emergency",
  "Sick Leave / Fever",
  "Family Urgent Matter",
  "Transport / Weather Issue",
];

export default function SubjectTeacherOverview({ profile, setTab }) {
  const [stats, setStats] = useState({ todayLogs: 0, totalLogs: 0, loading: true });
  const [recentLogs, setRecentLogs] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [events, setEvents] = useState([]);
  const [academicYear, setAcademicYear] = useState("2026-27");
  const { pushToast } = useNotifications();

  // Teacher Attendance State
  const [myAttendance, setMyAttendance] = useState(null);
  const [attendanceId, setAttendanceId] = useState(null);
  const [punchData, setPunchData] = useState(null);
  const [loadingAttendance, setLoadingAttendance] = useState(true);

  // Live Proxy Duties Assigned to Me Today & Coverage for My Lectures if Absent
  const [myProxyDuties, setMyProxyDuties] = useState([]);
  const [myCoveredLectures, setMyCoveredLectures] = useState([]);

  // Absence Reason Modal State
  const [showAbsentModal, setShowAbsentModal] = useState(false);
  const [absentReason, setAbsentReason] = useState("");
  const [submittingAbsent, setSubmittingAbsent] = useState(false);

  // Check-Out Confirmation Modal State
  const [checkOutModal, setCheckOutModal] = useState(null);
  const [earlyReason, setEarlyReason] = useState("");
  const [submittingCheckOut, setSubmittingCheckOut] = useState(false);

  const greeting = getTimeGreeting();
  const formattedName = getFirstName(profile?.name || "Teacher");
  const assignments = Array.isArray(profile?.teachingAssignments) ? profile.teachingAssignments : [];

  useEffect(() => {
    const today = getLocalDateStr();

    const fetchConfig = async () => {
      try {
        const snap = await getDoc(doc(db, "school_config", "general"));
        if (snap.exists() && snap.data().academicYear) {
          setAcademicYear(snap.data().academicYear);
        }
      } catch (err) {
        console.error("Config fetch error:", err);
      }
    };
    fetchConfig();

    // 1. Listen to Teacher's Daily Lecture Logs
    const qLogs = query(
      collection(db, "teacher_logs"),
      where("teacherUid", "==", profile.uid),
      orderBy("logDate", "desc"),
      limit(10)
    );

    const unsubLogs = onSnapshot(
      qLogs,
      (snap) => {
        const logsList = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        let todayCount = 0;
        logsList.forEach((log) => {
          if (log.logDate === today || log.dateStr === today) {
            todayCount++;
          }
        });

        setStats({
          todayLogs: todayCount,
          totalLogs: snap.size,
          loading: false,
        });
        setRecentLogs(logsList.slice(0, 4));
      },
      () => {
        setStats({ todayLogs: 0, totalLogs: 0, loading: false });
      }
    );

    // 2. Role-Filtered Announcements Feed
    const qFeed = query(collection(db, "feed_posts"), orderBy("timestamp", "desc"));
    const unsubFeed = onSnapshot(qFeed, (snap) => {
      const allPosts = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      const relevant = allPosts.filter(
        (p) => !p.targetRole || p.targetRole === "all" || p.targetRole === "staff"
      );
      setAnnouncements(relevant);
    });

    // 3. Admin Scheduled Events & Staff Meetings
    const qEvents = query(collection(db, "school_events"), orderBy("dateStr", "asc"));
    const unsubEvents = onSnapshot(qEvents, (snap) => {
      const allEvents = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      const relevantEvents = allEvents.filter(
        (e) => !e.targetAudience || e.targetAudience === "all" || e.targetAudience === "staff"
      );
      setEvents(relevantEvents);
    });

    // 4. Fetch Teacher's Own Daily Attendance Record
    const qAtt = query(
      collection(db, "teacher_attendance"),
      where("teacherUid", "==", profile.uid),
      where("dateStr", "==", today)
    );
    const unsubAtt = onSnapshot(qAtt, (snap) => {
      if (!snap.empty) {
        const record = snap.docs[0];
        setAttendanceId(record.id);
        const data = record.data();
        setMyAttendance(data.status || "Present");
        setPunchData(data);
      } else {
        setAttendanceId(null);
        setMyAttendance(null);
        setPunchData(null);
      }
      setLoadingAttendance(false);
    });

    // 5. Listen to Today's Proxy Assignments (Duties assigned to me OR covering for me)
    const qProxies = query(collection(db, "proxy_assignments"), where("dateStr", "==", today));
    const unsubProxies = onSnapshot(qProxies, (snap) => {
      const allToday = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      const assignedToMe = allToday
        .filter((p) => p.proxyTeacherUid === profile.uid && p.status === "Assigned")
        .sort((a, b) => Number(a.periodNumber) - Number(b.periodNumber));

      const coveringForMe = allToday
        .filter((p) => p.absentTeacherUid === profile.uid)
        .sort((a, b) => Number(a.periodNumber) - Number(b.periodNumber));

      setMyProxyDuties(assignedToMe);
      setMyCoveredLectures(coveringForMe);
    });

    return () => {
      unsubLogs();
      unsubFeed();
      unsubEvents();
      unsubAtt();
      unsubProxies();
    };
  }, [profile.uid]);

  // MORNING DUTY WINDOWS:
  // Up to 7:30 AM (450 mins) = Present (On Time)
  // 7:31 AM to 8:30 AM (510 mins) = Late Sign-in
  // After 8:30 AM = Closed / Auto-Marked Absent
  const getPunchStatus = () => {
    const now = new Date();
    const mins = now.getHours() * 60 + now.getMinutes();

    if (mins <= 450) {
      return { status: "Present", isLate: false, allowed: true, label: "On Time (≤ 7:30 AM)" };
    } else if (mins <= 510) {
      return { status: "Late", isLate: true, allowed: true, label: "Late Sign-in (Post 7:30 AM)" };
    } else {
      return { status: "Closed", isLate: false, allowed: false, label: "Closed after 8:30 AM" };
    }
  };

  // AUTOMATED SYNC: Update database to Absent if past 8:30 AM without a punch (Mon-Sat)
  useEffect(() => {
    if (loadingAttendance || myAttendance || attendanceId) return;

    const now = new Date();
    if (now.getDay() === 0) return;
    const mins = now.getHours() * 60 + now.getMinutes();

    if (mins > 510) {
      const autoMarkAbsentInDb = async () => {
        try {
          const today = getLocalDateStr();
          const payload = {
            teacherUid: profile.uid,
            teacherName: profile.name,
            dateStr: today,
            status: "Absent",
            reason: "Auto-marked: Reporting window closed (after 8:30 AM)",
            punchTime: "Auto-Absent",
            checkOutTime: null,
            isLate: false,
            timestamp: serverTimestamp(),
          };
          const docRef = await addDoc(collection(db, "teacher_attendance"), payload);
          setAttendanceId(docRef.id);
          setMyAttendance("Absent");
          setPunchData(payload);
          pushToast("Duty Status", "Reporting window closed (8:30 AM). Auto-marked as Absent.", "info");
        } catch (e) {
          console.error("Auto absent creation error:", e);
        }
      };
      autoMarkAbsentInDb();
    }
  }, [loadingAttendance, myAttendance, attendanceId, profile, pushToast]);

  const handlePunchIn = async () => {
    const statusCheck = getPunchStatus();
    if (!statusCheck.allowed) {
      pushToast("Window Closed", "Daily attendance punch-in closed at 8:30 AM. Contact administrator.", "error");
      return;
    }

    try {
      const today = getLocalDateStr();
      const timeString = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

      const payload = {
        teacherUid: profile.uid,
        teacherName: profile.name,
        dateStr: today,
        status: statusCheck.status,
        isLate: statusCheck.isLate,
        punchTime: timeString,
        checkOutTime: null,
        timestamp: serverTimestamp(),
      };

      if (attendanceId) {
        await updateDoc(doc(db, "teacher_attendance", attendanceId), payload);
      } else {
        await addDoc(collection(db, "teacher_attendance"), payload);
      }

      if (statusCheck.status === "Late") {
        pushToast("Late Punch-In", `Marked as Late (punched at ${timeString}, after 7:30 AM).`, "info");
      } else {
        pushToast("Attendance Marked", `Punched in successfully as Present at ${timeString}.`, "success");
      }
    } catch (err) {
      console.error("Attendance Error:", err);
      pushToast("Error", "Could not record duty attendance.", "error");
    }
  };

  // CHECK OUT / END SHIFT (REGULAR 2:00 PM / FRIDAY 12:00 PM)
  const handleCheckOutClick = () => {
    if (!attendanceId) return;

    const now = new Date();
    const currentMins = now.getHours() * 60 + now.getMinutes();
    const isFriday = now.getDay() === 5;
    const targetMins = isFriday ? 720 : 840;
    const targetLabel = isFriday ? "12:00 PM (Friday Schedule)" : "2:00 PM (Regular Schedule)";
    const isEarly = currentMins < targetMins;

    let timeDiffStr = "";
    if (isEarly) {
      const minutesEarly = targetMins - currentMins;
      const hours = Math.floor(minutesEarly / 60);
      const mins = minutesEarly % 60;
      timeDiffStr = hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
    }

    setEarlyReason("");
    setCheckOutModal({ isEarly, targetLabel, timeDiffStr });
  };

  const handleConfirmCheckOut = async (e) => {
    e.preventDefault();
    if (!attendanceId || !checkOutModal) return;

    setSubmittingCheckOut(true);
    try {
      const timeString = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

      await updateDoc(doc(db, "teacher_attendance", attendanceId), {
        checkOutTime: timeString,
        checkOutTimestamp: serverTimestamp(),
        isEarlyDeparture: checkOutModal.isEarly,
        earlyDepartureReason: checkOutModal.isEarly ? earlyReason.trim() || null : null,
      });

      pushToast(
        checkOutModal.isEarly ? "Early Sign-Out Logged" : "Shift Ended",
        `Check-out recorded at ${timeString}${checkOutModal.isEarly ? " (Early departure noted)" : ""}. Have a great evening!`,
        checkOutModal.isEarly ? "info" : "success"
      );
      setCheckOutModal(null);
      setEarlyReason("");
    } catch (err) {
      console.error("Check-out Error:", err);
      pushToast("Error", "Could not record check-out time.", "error");
    } finally {
      setSubmittingCheckOut(false);
    }
  };

  const handleConfirmAbsent = async (e) => {
    e.preventDefault();
    if (!absentReason.trim()) {
      pushToast("Reason Required", "Please provide a reason for your absence.", "error");
      return;
    }

    setSubmittingAbsent(true);
    try {
      const today = getLocalDateStr();
      const timeString = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

      const payload = {
        teacherUid: profile.uid,
        teacherName: profile.name,
        dateStr: today,
        status: "Absent",
        reason: absentReason.trim(),
        punchTime: timeString,
        checkOutTime: null,
        timestamp: serverTimestamp(),
      };

      if (attendanceId) {
        await updateDoc(doc(db, "teacher_attendance", attendanceId), payload);
      } else {
        await addDoc(collection(db, "teacher_attendance"), payload);
      }

      pushToast("Absence Reported", "Emergency absence reason recorded for administration review.", "info");
      setShowAbsentModal(false);
      setAbsentReason("");
    } catch (err) {
      console.error("Absence Submission Error:", err);
      pushToast("Error", "Could not submit absence notice.", "error");
    } finally {
      setSubmittingAbsent(false);
    }
  };

  const punchStatus = getPunchStatus();

  return (
    <div className="space-y-6 animate-in fade-in pb-16">
      {/* FACULTY ACADEMIC MASTHEAD */}
      <section className="academic-masthead p-5 sm:p-6">
        <div className="absolute inset-0 bg-academic-pattern opacity-45 pointer-events-none" aria-hidden="true" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-300">
                Faculty Academic Portal
              </span>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white/10 border border-gold-400/35 text-[11px] font-semibold text-gold-100 tabular-nums">
                {profile.classAssigned === "None"
                  ? "Roaming Subject Specialist"
                  : `Class In-Charge: ${profile.classAssigned}`}{" "}
                • {academicYear}
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-[1.75rem] font-semibold tracking-tight text-white leading-tight">
              {greeting}, {formattedName}
            </h1>
            <p className="text-sm text-slate-200/90 max-w-2xl leading-relaxed">
              Track assigned subject loads, review proxy duties, record daily lesson logs, and open curriculum e-books.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTab("syllabus")}
              className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-md bg-white/10 hover:bg-white/20 border border-white/25 text-white text-xs font-semibold transition-colors"
            >
              <Library size={15} /> E-Library Reference
            </button>
            <button
              type="button"
              onClick={() => setTab("teacher_logs")}
              className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-md bg-white hover:bg-gold-50 text-navy-900 text-xs font-semibold shadow-sm transition-colors"
            >
              <Plus size={15} /> Log Today&apos;s Lecture
            </button>
          </div>
        </div>
      </section>

      {/* DAILY DUTY ATTENDANCE BAR */}
      <div className="surface-card p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-l-[3px] border-l-navy-600 dark:border-l-gold-400">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-lg bg-navy-50 dark:bg-navy-500/20 border border-navy-200/80 dark:border-navy-700/60 text-navy-700 dark:text-navy-300 flex items-center justify-center shrink-0">
            <Clock size={20} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Duty Punch Status
              </h2>
              {myAttendance && (
                <StatusBadge
                  tone={
                    myAttendance === "Present"
                      ? "emerald"
                      : myAttendance === "Late"
                      ? "amber"
                      : "rose"
                  }
                  dot
                >
                  {myAttendance}
                </StatusBadge>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {new Date().toLocaleDateString("en-IN", {
                weekday: "long",
                month: "short",
                day: "numeric",
              })}
              {!myAttendance && punchStatus.allowed ? ` • ${punchStatus.label}` : ""}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto justify-start md:justify-end">
          {loadingAttendance ? (
            <SkeletonBlock className="h-10 w-48" />
          ) : myAttendance === "Present" || myAttendance === "Late" ? (
            <>
              <div className="px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-2 tabular-nums">
                <CheckCircle2
                  size={15}
                  className={myAttendance === "Present" ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"}
                />
                <span>In: {punchData?.punchTime || "Logged"}</span>
                {punchData?.checkOutTime && (
                  <>
                    <span className="text-slate-300 dark:text-slate-600">•</span>
                    <span className={punchData.isEarlyDeparture ? "text-amber-600 dark:text-amber-400 font-semibold" : ""}>
                      Out: {punchData.checkOutTime} {punchData.isEarlyDeparture ? "(Early)" : ""}
                    </span>
                  </>
                )}
              </div>

              {!punchData?.checkOutTime ? (
                <button
                  type="button"
                  onClick={handleCheckOutClick}
                  className="btn-primary h-10 text-xs"
                >
                  <LogOut size={15} /> Check Out
                </button>
              ) : (
                <StatusBadge tone="emerald" icon={CheckCircle2} size="md">
                  Shift Completed
                </StatusBadge>
              )}
            </>
          ) : myAttendance === "Absent" ? (
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone="rose" icon={XCircle} size="md">
                Marked Absent
              </StatusBadge>
              <button
                type="button"
                onClick={() => setShowAbsentModal(true)}
                className="btn-secondary h-9 text-xs text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-900/60"
              >
                {punchData?.reason && !punchData.reason.startsWith("Auto-marked")
                  ? "Update Reason"
                  : "Add Leave Reason"}
              </button>
            </div>
          ) : !punchStatus.allowed ? (
            <StatusBadge tone="rose" icon={XCircle} size="md">
              Auto-Absent (Window Closed after 8:30 AM)
            </StatusBadge>
          ) : (
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={handlePunchIn}
                className="flex-1 sm:flex-none h-10 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <CheckCircle2 size={15} /> Punch In
              </button>
              <button
                type="button"
                onClick={() => setShowAbsentModal(true)}
                className="flex-1 sm:flex-none btn-secondary h-10 text-xs hover:text-rose-600 dark:hover:text-rose-400"
              >
                Absent
              </button>
            </div>
          )}
        </div>
      </div>

      {/* LIVE PROXY DUTIES ASSIGNED TO THIS TEACHER TODAY */}
      {myProxyDuties.length > 0 && (
        <div className="surface-card border-amber-300/80 dark:border-amber-700/60 bg-amber-50/30 dark:bg-amber-950/10 p-5 md:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-amber-200/70 dark:border-amber-800/50 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 flex items-center justify-center shrink-0">
                <ArrowRightLeft size={18} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <StatusBadge tone="amber" dot>
                    Active Substitute Duty
                  </StatusBadge>
                  <span className="text-xs font-medium text-amber-700 dark:text-amber-300 tabular-nums">
                    {myProxyDuties.length} {myProxyDuties.length === 1 ? "Period" : "Periods"} Assigned
                  </span>
                </div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white mt-1">
                  Assigned Proxy Lectures Today
                </h3>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setTab("timetable")}
              className="btn-secondary h-9 text-xs w-fit"
            >
              <Calendar size={14} className="text-amber-600 dark:text-amber-400" /> View in Timetable
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {myProxyDuties.map((prox) => (
              <div key={prox.id} className="surface-card p-4 flex flex-col justify-between gap-3.5">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <StatusBadge tone="indigo">
                      {prox.periodLabel || `Period ${prox.periodNumber}`}
                    </StatusBadge>
                    <StatusBadge tone="amber">{prox.className}</StatusBadge>
                  </div>

                  <h4 className="text-base font-semibold text-slate-900 dark:text-white">
                    {prox.subject} — {prox.className}
                  </h4>
                  <p className="text-xs font-medium text-rose-600 dark:text-rose-400 mt-0.5">
                    Covering for {prox.absentTeacherName}
                  </p>
                  {prox.matchReason && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 surface-subtle px-3 py-1.5 rounded-lg">
                      {prox.matchReason}
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setTab("teacher_logs")}
                    className="btn-primary h-9 text-xs flex-1"
                  >
                    <BookOpenCheck size={14} /> Log Proxy Lecture
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab("attendance")}
                    className="btn-secondary h-9 text-xs"
                  >
                    <Users size={14} /> Proxy Roll Call
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* IF TEACHER IS ABSENT TODAY: SHOW WHO IS COVERING THEIR LECTURES */}
      {myAttendance === "Absent" && myCoveredLectures.length > 0 && (
        <div className="surface-card p-5 md:p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Substitute Coverage Arranged Today
            </h3>
            <StatusBadge tone="emerald" dot>
              {myCoveredLectures.length} Covered
            </StatusBadge>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {myCoveredLectures.map((cov) => (
              <div key={cov.id} className="surface-subtle p-3.5 rounded-lg space-y-1">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span className="text-indigo-600 dark:text-indigo-400">{cov.periodLabel}</span>
                  <span className="text-slate-500 dark:text-slate-400">{cov.className}</span>
                </div>
                <p className="font-semibold text-sm text-slate-900 dark:text-white">{cov.subject}</p>
                <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  Covered by: {cov.proxyTeacherName}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* STATS & METRICS ROW */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Taught Today"
          value={stats.todayLogs}
          loading={stats.loading}
          icon={CalendarDays}
          tone="emerald"
          meta="Lectures logged"
        />
        <StatCard
          label="Proxy Duties"
          value={myProxyDuties.length}
          icon={ArrowRightLeft}
          tone={myProxyDuties.length > 0 ? "amber" : "slate"}
          meta="Assigned today"
        />
        <StatCard
          label="Teaching Loads"
          value={assignments.length}
          icon={GraduationCap}
          tone="sky"
          meta="Allocated subjects"
        />
        <StatCard
          label="Academic Cycle"
          value={academicYear}
          icon={Users}
          tone="indigo"
          meta="Active session"
        />
      </div>

      {/* DYNAMIC TEACHING ALLOCATIONS */}
      <div className="surface-card p-5 md:p-6 space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <GraduationCap className="text-indigo-600 dark:text-indigo-400" size={18} />
              My Teaching Allocations
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Official classes and subjects authorized by Administration
            </p>
          </div>
          <StatusBadge tone="indigo">{assignments.length} Subjects Active</StatusBadge>
        </div>

        {assignments.length === 0 ? (
          <EmptyState
            compact
            icon={BookMarked}
            title="No subject allocations registered yet"
            description="Ask the administration office to allocate your teaching classes and subjects."
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5">
            {assignments.map((item, idx) => (
              <div
                key={item.id || idx}
                className="surface-subtle p-4 rounded-xl hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors flex flex-col justify-between gap-3"
              >
                <div>
                  <StatusBadge tone="indigo">{item.class}</StatusBadge>
                  <h4 className="font-semibold text-slate-900 dark:text-white text-base mt-2">
                    {item.subject}
                  </h4>
                </div>

                <div className="pt-3 border-t border-slate-200/70 dark:border-slate-700/70 flex justify-between items-center text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => setTab("teacher_logs")}
                    className="text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                  >
                    Log Period &rarr;
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab("syllabus")}
                    className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 flex items-center gap-1"
                  >
                    <Library size={13} /> Books
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* SCHEDULE & TIMELINE BREAKDOWN */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <div className="surface-card p-5 md:p-6 space-y-4">
            <div className="flex flex-wrap justify-between items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <BookOpenCheck className="text-indigo-600 dark:text-indigo-400" size={18} />
                  Recent Lecture Progress Logs
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Latest entries recorded in your curriculum logbook
                </p>
              </div>

              <button
                type="button"
                onClick={() => setTab("teacher_logs")}
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 group"
              >
                Open Full Logbook
                <ChevronRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
              </button>
            </div>

            {stats.loading ? (
              <div className="space-y-3">
                <SkeletonCard lines={2} hasIcon={false} />
                <SkeletonCard lines={2} hasIcon={false} />
              </div>
            ) : recentLogs.length === 0 ? (
              <EmptyState
                compact
                icon={BookMarked}
                title="No lectures logged yet"
                description="Log your lectures as you finish each period to maintain syllabus compliance."
                action={
                  <button
                    type="button"
                    onClick={() => setTab("teacher_logs")}
                    className="btn-primary h-9 text-xs"
                  >
                    Log Lecture Now
                  </button>
                }
              />
            ) : (
              <div className="space-y-3">
                {recentLogs.map((log) => (
                  <button
                    key={log.id}
                    type="button"
                    onClick={() => setTab("teacher_logs")}
                    className="w-full text-left p-4 rounded-xl surface-subtle hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors flex items-center justify-between gap-4 group"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <StatusBadge tone="indigo">{log.period || "Lecture"}</StatusBadge>
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          {log.targetClass} • {log.division === "None" ? "No Div" : `Div ${log.division}`}
                        </span>
                        <span className="text-xs text-slate-400 dark:text-slate-500 ml-auto tabular-nums">
                          {formatDate(log.logDate || log.dateStr)}
                        </span>
                      </div>

                      <h4 className="font-semibold text-slate-900 dark:text-white text-sm truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                        {log.subject}: {log.chapterName || log.progress || "Lecture Entry"}
                      </h4>

                      {log.contentBreakup && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {log.contentBreakup}
                        </p>
                      )}
                    </div>

                    <span className="w-8 h-8 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-300 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 flex items-center justify-center shrink-0">
                      <ArrowUpRight size={15} />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Events & Circulars */}
        <div className="space-y-6">
          {events.length > 0 && (
            <div className="surface-card p-5 md:p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <CalendarDays className="text-indigo-600 dark:text-indigo-400" size={17} />
                  Staff Briefings & Events
                </h3>
              </div>

              <div className="space-y-3">
                {events.map((ev) => (
                  <div key={ev.id} className="surface-subtle p-3.5 rounded-lg space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge tone="indigo">{ev.type || "Briefing"}</StatusBadge>
                      <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatDate(ev.dateStr)}
                      </span>
                    </div>
                    <h4 className="font-semibold text-slate-900 dark:text-white text-sm">
                      {ev.title}
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <Clock size={12} className="text-indigo-500" /> {ev.timeStr} •{" "}
                      <MapPin size={12} className="text-amber-500" /> {ev.location}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Staff Circulars */}
          <div className="surface-card p-5 md:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Megaphone className="text-indigo-600 dark:text-indigo-400" size={17} />
                Staff Announcements
              </h3>
            </div>

            {announcements.length === 0 ? (
              <EmptyState
                compact
                icon={Megaphone}
                title="No announcements yet"
                description="Official circulars will show up here."
              />
            ) : (
              <div className="space-y-3 max-h-[400px] overflow-y-auto scroll-thin pr-1">
                {announcements.map((post) => (
                  <div key={post.id} className="surface-subtle p-3.5 rounded-lg space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge tone="indigo">{post.category || "Staff Notice"}</StatusBadge>
                      <span className="text-xs text-slate-400 dark:text-slate-500">
                        {formatRelativeTime(post.timestamp)}
                      </span>
                    </div>
                    <h4 className="font-semibold text-slate-900 dark:text-white text-sm leading-snug">
                      {post.title}
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3 leading-relaxed">
                      {post.content}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* MODAL: EMERGENCY ABSENCE REASON DIALOG */}
      <ModalShell
        open={showAbsentModal}
        onClose={() => !submittingAbsent && setShowAbsentModal(false)}
        title="Declare Absence Reason"
        description="Emergency & Leave Notice"
        icon={
          <div className="w-9 h-9 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <AlertTriangle size={18} />
          </div>
        }
        maxWidth="md"
        footer={
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setShowAbsentModal(false)}
              disabled={submittingAbsent}
              className="btn-secondary h-10 text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="subject-absence-form"
              disabled={submittingAbsent || !absentReason.trim()}
              className="h-10 px-4 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              {submittingAbsent ? "Submitting..." : <>Submit Leave Notice <Send size={14} /></>}
            </button>
          </div>
        }
      >
        <form id="subject-absence-form" onSubmit={handleConfirmAbsent} className="space-y-4">
          <div>
            <p className="card-label mb-2">Quick Reason Category</p>
            <div className="flex flex-wrap gap-1.5">
              {ABSENCE_QUICK_REASONS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setAbsentReason((prev) => (prev ? `${prev}. ${item}` : item))}
                  className="px-2.5 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 transition-colors"
                >
                  + {item}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="subject-absence-reason" className="block card-label mb-1.5">
              Detailed Reason / Explanation
            </label>
            <textarea
              id="subject-absence-reason"
              rows={4}
              value={absentReason}
              onChange={(e) => setAbsentReason(e.target.value)}
              placeholder="Explain why you are unable to attend school today for administration review..."
              className="control-input h-auto py-2.5 resize-none"
              required
            />
          </div>
        </form>
      </ModalShell>

      {/* MODAL: SHIFT CHECK-OUT CONFIRMATION */}
      <ModalShell
        open={Boolean(checkOutModal)}
        onClose={() => !submittingCheckOut && setCheckOutModal(null)}
        title={checkOutModal?.isEarly ? "Confirm Early Departure Check-Out" : "End Shift & Check Out"}
        description={
          checkOutModal?.isEarly
            ? `Standard departure is ${checkOutModal.targetLabel}. You are signing out ${checkOutModal.timeDiffStr} early.`
            : "Record your end-of-shift departure time for today."
        }
        icon={
          <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <LogOut size={18} />
          </div>
        }
        maxWidth="sm"
        footer={
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setCheckOutModal(null)}
              disabled={submittingCheckOut}
              className="btn-secondary h-10 text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="subject-checkout-form"
              disabled={submittingCheckOut}
              className="btn-primary h-10 text-xs"
            >
              {submittingCheckOut ? "Recording..." : "Confirm Check Out"}
            </button>
          </div>
        }
      >
        <form id="subject-checkout-form" onSubmit={handleConfirmCheckOut} className="space-y-3">
          {checkOutModal?.isEarly ? (
            <div>
              <label htmlFor="subject-early-reason" className="block card-label mb-1.5">
                Optional Early Sign-Out Reason
              </label>
              <input
                id="subject-early-reason"
                type="text"
                value={earlyReason}
                onChange={(e) => setEarlyReason(e.target.value)}
                placeholder="e.g. Permission, Doctor appointment, Official duty"
                className="control-input"
              />
            </div>
          ) : (
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Confirm to log your check-out timestamp now.
            </p>
          )}
        </form>
      </ModalShell>
    </div>
  );
}
