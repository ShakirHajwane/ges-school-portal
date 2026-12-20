import React, { useState, useEffect, useRef } from "react";
import { collection, query, where, getDocs, onSnapshot, orderBy } from "firebase/firestore";
import {
  IndianRupee,
  BookOpen,
  MessageCircle,
  Flag,
  Megaphone,
  Gift,
  AlertTriangle,
  Calendar,
  CalendarCheck,
  Sparkles,
} from "lucide-react";
import { db } from "../../firebase";
import { useNotifications } from "../../contexts/NotificationContext";
import { getTimeGreeting, getFirstName, formatDate, formatRelativeTime } from "../../lib/format";
import { PageHeader, StatCard, StatusBadge, EmptyState, SkeletonCard } from "../ui";
import { CircularStat } from "../shared/UIBits";
import { FEES_ENABLED } from "../../lib/features";

export default function StudentOverview({ profile, setTab }) {
  const { pushToast } = useNotifications();

  const [attendance, setAttendance] = useState({ present: 0, total: 0 });
  const [announcements, setAnnouncements] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [greeting, setGreeting] = useState("Hello");

  const hasGreetedRef = useRef(false);

  // --- BIRTHDAY LOGIC ---
  const today = new Date();
  const isBirthday =
    profile?.dob &&
    parseInt(profile.dob.split("-")[1], 10) === today.getMonth() + 1 &&
    parseInt(profile.dob.split("-")[2], 10) === today.getDate();

  const formattedName = getFirstName(profile?.name || "Student");

  useEffect(() => {
    setGreeting(getTimeGreeting());

    if (isBirthday && !hasGreetedRef.current) {
      pushToast(
        "Happy Birthday! 🎉",
        `Wishing you a fantastic day, ${formattedName}!`,
        "success"
      );
      hasGreetedRef.current = true;
    }

    // Fetch Filtered Feed & Upcoming Campus Events (Targeted for All or Students)
    const qFeed = query(collection(db, "feed_posts"), orderBy("timestamp", "desc"));
    const unsubFeed = onSnapshot(
      qFeed,
      (snap) => {
        const allPosts = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        const relevantPosts = allPosts.filter(
          (p) => !p.targetRole || p.targetRole === "all" || p.targetRole === "student"
        );
        setAnnouncements(relevantPosts);
        setLoading(false);
      },
      () => setLoading(false)
    );

    const qEvents = query(collection(db, "school_events"), orderBy("dateStr", "asc"));
    const unsubEvents = onSnapshot(
      qEvents,
      (snap) => {
        const allEvents = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        const relevantEvents = allEvents.filter(
          (e) =>
            (!e.targetAudience ||
              e.targetAudience === "all" ||
              e.targetAudience === "student") &&
            e.status !== "Completed" &&
            e.status !== "Cancelled"
        );
        setEvents(relevantEvents);
      },
      (err) => console.error("Student events error:", err)
    );

    if (!profile?.classAssigned || !profile?.rollNo) {
      return () => {
        unsubFeed();
        unsubEvents();
      };
    }

    // Fetch Attendance (Handles string vs number roll numbers reliably)
    const fetchAttendance = async () => {
      try {
        const q = query(
          collection(db, "attendance_logs"),
          where("class", "==", profile.classAssigned)
        );
        const snap = await getDocs(q);

        let presentDays = 0;
        const totalDays = snap.docs.length;

        snap.docs.forEach((docSnap) => {
          const data = docSnap.data();
          const presentList = data.present_students || [];
          if (presentList.some((r) => Number(r) === Number(profile.rollNo))) {
            presentDays++;
          }
        });

        setAttendance({ present: presentDays, total: totalDays });
      } catch (err) {
        console.error("Error fetching attendance:", err);
      }
    };

    fetchAttendance();
    return () => {
      unsubFeed();
      unsubEvents();
    };
  }, [profile, isBirthday, formattedName, pushToast]);

  const attendancePercentage =
    attendance.total > 0 ? Math.round((attendance.present / attendance.total) * 100) : 100;
  const isDefaulter = attendancePercentage < 75 && attendance.total > 0;

  const absentCount = Math.max(0, attendance.total - attendance.present);

  return (
    <div className="space-y-6 animate-in fade-in pb-12">
      {/* ACADEMIC MASTHEAD */}
      <section className="academic-masthead p-5 sm:p-6">
        <div className="absolute inset-0 bg-academic-pattern opacity-45 pointer-events-none" aria-hidden="true" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            <div className="hidden sm:flex w-14 h-14 rounded-lg bg-white p-1.5 ring-2 ring-gold-400/55 shadow-sm items-center justify-center shrink-0">
              <img
                src="/image_fb2539.png"
                alt="G.E.S. Crest"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-300">
                  {isBirthday ? "Student Celebration" : "G.E.S. Student Academic Portal"}
                </span>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white/10 border border-gold-400/35 text-[11px] font-semibold text-gold-100 tabular-nums">
                  {isBirthday ? (
                    <Gift size={12} className="text-gold-300 shrink-0" />
                  ) : (
                    <Sparkles size={12} className="text-gold-300 shrink-0" />
                  )}
                  {isBirthday
                    ? "Special Day • Happy Birthday"
                    : `${profile?.classAssigned || "Student"} • Roll ${profile?.rollNo || "—"}`}
                </span>
              </div>
              <h1 className="font-display text-2xl sm:text-[1.75rem] font-semibold tracking-tight text-white leading-tight">
                {isBirthday ? `Happy Birthday, ${formattedName}!` : `${greeting}, ${formattedName}`}
              </h1>
              <p className="text-sm text-slate-200/90 max-w-2xl leading-relaxed">
                {isBirthday
                  ? "Wishing you a joyful birthday and a successful academic year ahead from Gowalkot Education Society."
                  : "Official circulars, upcoming campus events, academic schedule, and your live attendance register."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTab("timetable")}
              className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-md bg-white/10 hover:bg-white/20 border border-white/25 text-white text-xs font-semibold transition-colors"
            >
              <Calendar size={15} /> Timetable
            </button>
            <button
              type="button"
              onClick={() => setTab("syllabus")}
              className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-md bg-white hover:bg-gold-50 text-navy-900 text-xs font-semibold shadow-sm transition-colors"
            >
              <BookOpen size={15} /> Open E-Library
            </button>
          </div>
        </div>
      </section>

      {/* TOP SUMMARY & ACADEMIC STANDING GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Stats + Quick Shortcuts */}
        <div className="lg:col-span-2 flex flex-col gap-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard
              label="Attendance Rate"
              value={`${attendancePercentage}%`}
              icon={CalendarCheck}
              tone={isDefaulter ? "rose" : "emerald"}
              meta={isDefaulter ? "Below 75% target" : "Good standing"}
              onClick={() => setTab("records")}
            />
            <StatCard
              label="Days Present"
              value={`${attendance.present} / ${attendance.total}`}
              icon={Calendar}
              tone="navy"
              meta="Logged sessions"
              onClick={() => setTab("records")}
            />
            <StatCard
              label="Attendance Flag"
              value={isDefaulter ? "1 Alert" : "0 Flags"}
              icon={Flag}
              tone={isDefaulter ? "rose" : "emerald"}
              meta={isDefaulter ? "Action advised" : "Minimum 75% met"}
            />
          </div>

          <div className="surface-card p-5 flex-1 flex flex-col justify-between gap-3.5">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Quick Student Workspace
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Direct module shortcuts
              </span>
            </div>
            <div
              className={`grid grid-cols-2 ${
                FEES_ENABLED ? "sm:grid-cols-4" : "sm:grid-cols-3"
              } gap-3`}
            >
              <button
                type="button"
                onClick={() => setTab("timetable")}
                className="p-4 rounded-lg bg-slate-50/80 dark:bg-slate-850 border border-slate-200/90 dark:border-slate-800 hover:border-navy-400 dark:hover:border-navy-500 hover:bg-navy-50/40 dark:hover:bg-navy-900/25 transition-colors flex flex-col items-start gap-2.5 text-left group min-h-[92px]"
              >
                <div className="w-9 h-9 rounded-md bg-navy-50 dark:bg-navy-500/20 text-navy-700 dark:text-navy-300 ring-1 ring-inset ring-navy-600/15 dark:ring-navy-400/25 flex items-center justify-center">
                  <Calendar size={18} />
                </div>
                <span className="font-semibold text-sm text-slate-800 dark:text-slate-100 group-hover:text-navy-700 dark:group-hover:text-navy-300">
                  Timetable
                </span>
              </button>

              {FEES_ENABLED && (
                <button
                  type="button"
                  onClick={() => setTab("fees")}
                  className="p-4 rounded-lg bg-slate-50/80 dark:bg-slate-850 border border-slate-200/90 dark:border-slate-800 hover:border-gold-400 dark:hover:border-gold-500/70 hover:bg-gold-50/40 dark:hover:bg-gold-900/15 transition-colors flex flex-col items-start gap-2.5 text-left group min-h-[92px]"
                >
                  <div className="w-9 h-9 rounded-md bg-gold-50 dark:bg-gold-500/15 text-gold-700 dark:text-gold-300 ring-1 ring-inset ring-gold-600/20 dark:ring-gold-400/25 flex items-center justify-center">
                    <IndianRupee size={18} />
                  </div>
                  <span className="font-semibold text-sm text-slate-800 dark:text-slate-100 group-hover:text-gold-800 dark:group-hover:text-gold-300">
                    Pay Fees
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setTab("syllabus")}
                className="p-4 rounded-lg bg-slate-50/80 dark:bg-slate-850 border border-slate-200/90 dark:border-slate-800 hover:border-sky-400 dark:hover:border-sky-600 hover:bg-sky-50/40 dark:hover:bg-sky-900/20 transition-colors flex flex-col items-start gap-2.5 text-left group min-h-[92px]"
              >
                <div className="w-9 h-9 rounded-md bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 ring-1 ring-inset ring-sky-600/15 dark:ring-sky-400/25 flex items-center justify-center">
                  <BookOpen size={18} />
                </div>
                <span className="font-semibold text-sm text-slate-800 dark:text-slate-100 group-hover:text-sky-700 dark:group-hover:text-sky-300">
                  E-Library
                </span>
              </button>

              <button
                type="button"
                onClick={() => setTab("chat")}
                className="p-4 rounded-lg bg-slate-50/80 dark:bg-slate-850 border border-slate-200/90 dark:border-slate-800 hover:border-navy-400 dark:hover:border-navy-500 hover:bg-navy-50/40 dark:hover:bg-navy-900/25 transition-colors flex flex-col items-start gap-2.5 text-left group min-h-[92px]"
              >
                <div className="w-9 h-9 rounded-md bg-slate-200/70 dark:bg-slate-800 text-navy-700 dark:text-slate-200 ring-1 ring-inset ring-slate-300 dark:ring-slate-700 flex items-center justify-center">
                  <MessageCircle size={18} />
                </div>
                <span className="font-semibold text-sm text-slate-800 dark:text-slate-100 group-hover:text-navy-700 dark:group-hover:text-navy-300">
                  Teacher Chat
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Right: Balanced Academic Standing Summary */}
        <div className="surface-card p-5 border-t-[2.5px] border-t-navy-700 dark:border-t-navy-400 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Academic Standing
            </h2>
            <StatusBadge tone={isDefaulter ? "rose" : "emerald"} dot>
              {isDefaulter ? "Below Target" : "Good Standing"}
            </StatusBadge>
          </div>

          <div className="flex items-center justify-center py-1">
            <CircularStat
              size={112}
              stroke={10}
              percent={attendancePercentage}
              tone={isDefaulter ? "rose" : "emerald"}
              label="Overall Attendance"
              sublabel={`${attendance.present} of ${attendance.total} sessions`}
            />
          </div>

          <div className="space-y-2.5">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-md bg-slate-50 dark:bg-slate-850 border border-slate-200/80 dark:border-slate-800 px-2 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Present
                </p>
                <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                  {attendance.present}
                </p>
              </div>
              <div className="rounded-md bg-slate-50 dark:bg-slate-850 border border-slate-200/80 dark:border-slate-800 px-2 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Absent
                </p>
                <p className="text-sm font-semibold text-crimson-700 dark:text-rose-400 tabular-nums mt-0.5">
                  {absentCount}
                </p>
              </div>
              <div className="rounded-md bg-slate-50 dark:bg-slate-850 border border-slate-200/80 dark:border-slate-800 px-2 py-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Target
                </p>
                <p className="text-sm font-semibold text-navy-800 dark:text-slate-200 tabular-nums mt-0.5">
                  75%
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setTab("records")}
              className="btn-secondary w-full h-9 text-xs"
            >
              <CalendarCheck size={14} /> View Attendance Register
            </button>
          </div>
        </div>
      </div>

      {/* UPCOMING CAMPUS EVENTS */}
      {events.length > 0 && (
        <div className="surface-card p-5 md:p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Calendar size={18} className="text-indigo-600 dark:text-indigo-400" />
              Upcoming Campus Events
            </h3>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
              {events.length} scheduled
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {events.slice(0, 6).map((ev) => (
              <div key={ev.id} className="surface-subtle rounded-xl p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <StatusBadge tone="indigo">{ev.type || "School Event"}</StatusBadge>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {formatDate(ev.dateStr)}
                  </span>
                </div>
                <h4 className="font-semibold text-slate-900 dark:text-white text-sm leading-snug">
                  {ev.title}
                </h4>
                {ev.description && (
                  <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                    {ev.description}
                  </p>
                )}
                <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="truncate">{ev.location || "School Campus"}</span>
                  <span className="shrink-0 font-medium text-indigo-600 dark:text-indigo-400 tabular-nums">
                    {ev.timeStr || ""}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SCHOOL TIMELINE FEED */}
      <div className="surface-card p-5 md:p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Megaphone size={18} className="text-indigo-600 dark:text-indigo-400" />
            School Timeline Feed
          </h3>
          {!loading && announcements.length > 0 && (
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {announcements.length} notices
            </span>
          )}
        </div>

        {loading ? (
          <div className="space-y-3">
            <SkeletonCard lines={2} />
            <SkeletonCard lines={2} />
          </div>
        ) : announcements.length === 0 ? (
          <EmptyState
            compact
            icon={Megaphone}
            title="No announcements yet"
            description="Official notices and circulars posted by the school office will show up here."
          />
        ) : (
          <div className="space-y-3.5">
            {announcements.map((post) => {
              const isUrgent = post.priority === "Urgent Alert";
              const isHigh = post.priority === "High Priority";

              return (
                <div key={post.id} className="surface-subtle rounded-xl p-4 md:p-5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isUrgent && (
                        <StatusBadge tone="rose" icon={AlertTriangle}>
                          Urgent Alert
                        </StatusBadge>
                      )}
                      {isHigh && <StatusBadge tone="amber">High Priority</StatusBadge>}
                      {post.category && <StatusBadge tone="indigo">{post.category}</StatusBadge>}
                    </div>
                    <span className="text-xs text-slate-400 dark:text-slate-500 tabular-nums">
                      {formatRelativeTime(post.timestamp)}
                    </span>
                  </div>

                  <h4 className="font-semibold text-slate-900 dark:text-white text-base">
                    {post.title}
                  </h4>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                    {post.content}
                  </p>
                  <p className="text-xs text-slate-400 dark:text-slate-500 pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
                    Posted by {post.author || "School Office"}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
