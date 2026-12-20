import React, { useEffect, useState } from "react";
import {
  collection,
  query,
  where,
  getDocs,
  onSnapshot,
  doc,
  updateDoc,
  addDoc,
  serverTimestamp,
  orderBy,
} from "firebase/firestore";
import {
  Users,
  CheckCircle2,
  MessageCircle,
  ChevronRight,
  UserSquare2,
  XCircle,
  Clock,
  CalendarDays,
  Calendar,
  AlertTriangle,
  Send,
  LogOut,
  ArrowRightLeft,
  BookOpenCheck,
  MapPin,
  Video,
  ClipboardCheck,
} from "lucide-react";
import { db } from "../../firebase";
import { useClassMeta } from "../../lib/useClassMeta";
import {
  PageHeader,
  StatCard,
  StatusBadge,
  EmptyState,
  SkeletonBlock,
  ModalShell,
} from "../ui";
import { useNotifications } from "../../contexts/NotificationContext";
import { getTimeGreeting, getFirstName, formatDate } from "../../lib/format";
import { getLocalDateStr } from "../../lib/proxyEngine";

const ABSENCE_QUICK_REASONS = [
  "Medical Emergency",
  "Sick Leave / Fever",
  "Family Urgent Matter",
  "Transport / Weather Issue",
];

export default function TeacherOverview({ profile, setTab }) {
  const meta = useClassMeta(profile.classAssigned);
  const [todayPresent, setTodayPresent] = useState(null);
  const [unreadMsgs, setUnreadMsgs] = useState(0);
  const { pushToast } = useNotifications();

  // Teacher Attendance State
  const [myAttendance, setMyAttendance] = useState(null);
  const [attendanceId, setAttendanceId] = useState(null);
  const [punchData, setPunchData] = useState(null);
  const [loadingAttendance, setLoadingAttendance] = useState(true);

  // Live Proxy Duties Assigned to Me Today & Coverage for My Lectures if Absent
  const [myProxyDuties, setMyProxyDuties] = useState([]);
  const [myCoveredLectures, setMyCoveredLectures] = useState([]);
  const [events, setEvents] = useState([]);

  // Absence Reason Modal State
  const [showAbsentModal, setShowAbsentModal] = useState(false);
  const [absentReason, setAbsentReason] = useState("");
  const [submittingAbsent, setSubmittingAbsent] = useState(false);

  // Check-Out Confirmation Modal State
  const [checkOutModal, setCheckOutModal] = useState(null);
  const [earlyReason, setEarlyReason] = useState("");
  const [submittingCheckOut, setSubmittingCheckOut] = useState(false);

  const [greeting, setGreeting] = useState("Hello");

  useEffect(() => {
    setGreeting(getTimeGreeting());
    const today = getLocalDateStr();

    // 1. Fetch Class Stats if homeroom is assigned
    const fetchToday = async () => {
      try {
        if (!profile.classAssigned || profile.classAssigned === "None") return;
        const q = query(collection(db, "attendance_logs"), where("class", "==", profile.classAssigned));
        const snap = await getDocs(q);
        let count = null;
        snap.forEach((d) => {
          const data = d.data();
          if (data.dateStr === today || data.date?.includes(today)) {
            count = data.present_students?.length ?? 0;
          }
        });
        setTodayPresent(count);
      } catch (err) {
        console.error("Class attendance summary error:", err);
      }
    };
    fetchToday();

    let unsubThreads = () => {};
    if (profile.classAssigned && profile.classAssigned !== "None") {
      const qThreads = query(collection(db, "chat_threads"), where("class", "==", profile.classAssigned));
      unsubThreads = onSnapshot(
        qThreads,
        (snap) => setUnreadMsgs(snap.docs.reduce((sum, d) => sum + (d.data().unreadForStaff || 0), 0)),
        (err) => console.error("Unread messages listener error:", err)
      );
    }

    // 2. Fetch Teacher's Own Daily Attendance Record
    const qAtt = query(
      collection(db, "teacher_attendance"),
      where("teacherUid", "==", profile.uid),
      where("dateStr", "==", today)
    );
    const unsubAtt = onSnapshot(
      qAtt,
      (snap) => {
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
      },
      (err) => {
        console.error("Teacher attendance listener error:", err);
        setLoadingAttendance(false);
      }
    );

    // 3. Listen to Today's Proxy Assignments (Duties assigned to me OR covering for me)
    const qProxies = query(collection(db, "proxy_assignments"), where("dateStr", "==", today));
    const unsubProxies = onSnapshot(
      qProxies,
      (snap) => {
        const allToday = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        const assignedToMe = allToday
          .filter((p) => p.proxyTeacherUid === profile.uid && p.status === "Assigned")
          .sort((a, b) => Number(a.periodNumber) - Number(b.periodNumber));

        const coveringForMe = allToday
          .filter((p) => p.absentTeacherUid === profile.uid)
          .sort((a, b) => Number(a.periodNumber) - Number(b.periodNumber));

        setMyProxyDuties(assignedToMe);
        setMyCoveredLectures(coveringForMe);
      },
      (err) => console.error("Proxies listener error:", err)
    );

    // 4. Listen to Upcoming Campus Events (targeted at staff or all)
    const qEvents = query(collection(db, "school_events"), orderBy("dateStr", "asc"));
    const unsubEvents = onSnapshot(
      qEvents,
      (snap) => {
        const allEvents = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setEvents(
          allEvents.filter(
            (e) =>
              (!e.targetAudience || e.targetAudience === "all" || e.targetAudience === "staff") &&
              e.status !== "Completed" &&
              e.status !== "Cancelled"
          )
        );
      },
      (err) => console.error("Events listener error:", err)
    );

    return () => {
      unsubThreads();
      unsubAtt();
      unsubProxies();
      unsubEvents();
    };
  }, [profile.classAssigned, profile.uid]);

  // MORNING DUTY WINDOWS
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

  // AUTOMATED SYNC: Past 8:30 AM without punch -> Auto-Absent (Mon-Sat)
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

  // OPEN CHECK-OUT MODAL (REGULAR 2:00 PM / FRIDAY 12:00 PM)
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

      pushToast("Absence Reported", "Emergency absence reason recorded for administrative review.", "info");
      setShowAbsentModal(false);
      setAbsentReason("");
    } catch (err) {
      console.error("Absence Submission Error:", err);
      pushToast("Error", "Could not submit absence notice.", "error");
    } finally {
      setSubmittingAbsent(false);
    }
  };

  const formattedName = getFirstName(profile?.name || "Teacher");
  const punchStatus = getPunchStatus();
  const attendancePct =
    todayPresent !== null && meta.strength ? Math.round((todayPresent / meta.strength) * 100) : null;

  return (
    <div className="space-y-6 animate-in fade-in pb-12">
      {/* FACULTY HOMEROOM MASTHEAD */}
      <section className="academic-masthead p-5 sm:p-6">
        <div className="absolute inset-0 bg-academic-pattern opacity-45 pointer-events-none" aria-hidden="true" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-300">
                Faculty Homeroom Portal
              </span>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white/10 border border-gold-400/35 text-[11px] font-semibold text-gold-100">
                Homeroom: {profile.classAssigned || "Assigned"}
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-[1.75rem] font-semibold tracking-tight text-white leading-tight">
              {greeting}, {formattedName}
            </h1>
            <p className="text-sm text-slate-200/90 max-w-2xl leading-relaxed">
              Manage homeroom attendance, review assigned proxy substitutions, reply to parent inquiries, and log daily classes.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTab("directory")}
              className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-md bg-white/10 hover:bg-white/20 border border-white/25 text-white text-xs font-semibold transition-colors"
            >
              <UserSquare2 size={15} /> Class Register
            </button>
            <button
              type="button"
              onClick={() => setTab("attendance")}
              className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-md bg-white hover:bg-gold-50 text-navy-900 text-xs font-semibold shadow-sm transition-colors"
            >
              <ClipboardCheck size={15} /> Attendance Matrix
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
                Daily Duty Attendance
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
                year: "numeric",
              })}
              {!myAttendance && punchStatus.allowed ? ` • ${punchStatus.label}` : ""}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto justify-start md:justify-end">
          {loadingAttendance ? (
            <SkeletonBlock className="w-48 h-10" />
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
                  ? "Update Leave Reason"
                  : "Declare Leave Reason"}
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
                className="flex-1 sm:flex-none h-10 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              >
                <CheckCircle2 size={15} /> Punch In
              </button>
              <button
                type="button"
                onClick={() => setShowAbsentModal(true)}
                className="flex-1 sm:flex-none btn-secondary h-10 text-xs hover:text-rose-600 dark:hover:text-rose-400"
              >
                Mark Absent
              </button>
            </div>
          )}
        </div>
      </div>

      {/* KPI STRIP */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <StatCard
          label="Total Class Roster"
          value={meta.strength ?? 0}
          loading={meta.loading}
          icon={Users}
          tone="indigo"
          meta={profile.classAssigned || "Homeroom"}
        />
        <StatCard
          label="Students Present Today"
          value={todayPresent === null ? "—" : todayPresent}
          icon={CalendarDays}
          tone="emerald"
          meta={attendancePct !== null ? `${attendancePct}% attendance` : "Roll call pending"}
          onClick={() => setTab("attendance")}
        />
        <StatCard
          label="Unread Parent Msgs"
          value={unreadMsgs}
          icon={MessageCircle}
          tone={unreadMsgs > 0 ? "rose" : "slate"}
          meta={unreadMsgs > 0 ? "Needs reply" : "All caught up"}
          onClick={() => setTab("inbox")}
        />
      </div>

      {/* LIVE PROXY DUTIES (WHEN ASSIGNED TODAY) */}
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
                    {myProxyDuties.length} {myProxyDuties.length === 1 ? "Period" : "Periods"} Today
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
              <div
                key={prox.id}
                className="surface-card p-4 flex flex-col justify-between gap-3.5"
              >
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
                    <Users size={14} /> Roll Call
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* IF ABSENT TODAY: SUBSTITUTE COVERAGE */}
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

      {/* SPLIT SECTION: WORKSPACE SHORTCUTS & UPCOMING EVENTS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <div className="surface-card p-5 md:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Daily Operations & Homeroom Tools
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Jump directly to core teaching workflows
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <button
                type="button"
                onClick={() => setTab("attendance")}
                className="p-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-left flex flex-col justify-between gap-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 group"
              >
                <span className="text-[11px] font-medium uppercase tracking-wider text-indigo-200">
                  Daily Session
                </span>
                <span className="flex items-center justify-between font-semibold text-sm">
                  Attendance Matrix
                  <ChevronRight size={16} className="group-hover:translate-x-0.5 transition-transform" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => setTab("timetable")}
                className="p-4 rounded-xl surface-subtle hover:border-indigo-300 dark:hover:border-indigo-700 text-left flex flex-col justify-between gap-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 group"
              >
                <span className="card-label">Curriculum Routine</span>
                <span className="flex items-center justify-between font-semibold text-sm text-slate-900 dark:text-white">
                  Class Timetables
                  <Calendar size={16} className="text-indigo-600 dark:text-indigo-400" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => setTab("directory")}
                className="p-4 rounded-xl surface-subtle hover:border-indigo-300 dark:hover:border-indigo-700 text-left flex flex-col justify-between gap-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 group"
              >
                <span className="card-label">Student Profiles</span>
                <span className="flex items-center justify-between font-semibold text-sm text-slate-900 dark:text-white">
                  Class Register
                  <UserSquare2 size={16} className="text-indigo-600 dark:text-indigo-400" />
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Upcoming Campus Events */}
        <div className="surface-card p-5 md:p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <CalendarDays size={17} className="text-indigo-600 dark:text-indigo-400" />
              Upcoming Events
            </h3>
            {events.length > 0 && (
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                {events.length} scheduled
              </span>
            )}
          </div>

          {events.length === 0 ? (
            <EmptyState
              compact
              icon={CalendarDays}
              title="No upcoming events"
              description="Scheduled briefings and staff events will appear here."
            />
          ) : (
            <div className="space-y-3">
              {events.slice(0, 4).map((ev) => (
                <div key={ev.id} className="surface-subtle p-3.5 rounded-lg space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge tone="indigo">{ev.type || "Event"}</StatusBadge>
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatDate(ev.dateStr)} {ev.timeStr ? `• ${ev.timeStr}` : ""}
                    </span>
                  </div>
                  <h4 className="font-semibold text-sm text-slate-900 dark:text-white leading-snug">
                    {ev.title}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 truncate">
                    <MapPin size={12} className="text-indigo-500 shrink-0" /> {ev.location || "Campus"}
                  </p>
                  {ev.meetLink && (
                    <a
                      href={ev.meetLink}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline pt-0.5"
                    >
                      <Video size={12} /> Join Online Link
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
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
              form="teacher-absence-form"
              disabled={submittingAbsent || !absentReason.trim()}
              className="h-10 px-4 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              {submittingAbsent ? "Submitting..." : <>Submit Leave Notice <Send size={14} /></>}
            </button>
          </div>
        }
      >
        <form id="teacher-absence-form" onSubmit={handleConfirmAbsent} className="space-y-4">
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
            <label htmlFor="teacher-absence-reason" className="block card-label mb-1.5">
              Detailed Reason / Explanation
            </label>
            <textarea
              id="teacher-absence-reason"
              rows={4}
              value={absentReason}
              onChange={(e) => setAbsentReason(e.target.value)}
              placeholder="Explain why you are unable to attend school today for administrative review..."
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
              form="teacher-checkout-form"
              disabled={submittingCheckOut}
              className="btn-primary h-10 text-xs"
            >
              {submittingCheckOut ? "Recording..." : "Confirm Check Out"}
            </button>
          </div>
        }
      >
        <form id="teacher-checkout-form" onSubmit={handleConfirmCheckOut} className="space-y-3">
          {checkOutModal?.isEarly ? (
            <div>
              <label htmlFor="early-reason" className="block card-label mb-1.5">
                Optional Early Sign-Out Reason
              </label>
              <input
                id="early-reason"
                type="text"
                value={earlyReason}
                onChange={(e) => setEarlyReason(e.target.value)}
                placeholder="e.g. Permission, Doctor appointment, Official work"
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
