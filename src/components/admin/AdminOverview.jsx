import React, { useEffect, useState } from "react";
import { collection, query, getDocs, onSnapshot, orderBy, doc } from "firebase/firestore";
import {
  ShieldAlert, Users, BookOpen, UserCog, CreditCard,
  Megaphone, CalendarDays, ArrowUpRight, Clock, MapPin, ShieldCheck
} from "lucide-react";
import { db } from "../../firebase";
import { useAuth } from "../../contexts/AuthContext";
import { getTimeGreeting, getFirstName, formatDate } from "../../lib/format";
import { PageHeader, StatCard, StatusBadge, EmptyState, SkeletonCard } from "../ui";
import { FEES_ENABLED } from "../../lib/features";

export default function AdminOverview({ setTab }) {
  const { profile } = useAuth();
  const [stats, setStats] = useState({
    students: 0,
    staff: 0,
    alumni: 0,
    pendingApprovals: 0,
    loading: true
  });
  const [recentAnnouncements, setRecentAnnouncements] = useState([]);
  const [upcomingEvents, setUpcomingEvents] = useState([]);
  const [academicYear, setAcademicYear] = useState("2026-27");
  const [greeting, setGreeting] = useState("Hello");

  useEffect(() => {
    setGreeting(getTimeGreeting());

    // 0. Live Sync with Volatile School Settings (Academic Year)
    const unsubConfig = onSnapshot(doc(db, "school_config", "general"), (snap) => {
      if (snap.exists() && snap.data().academicYear) {
        setAcademicYear(snap.data().academicYear);
      }
    });

    // 1. Fetch System User Statistics
    const fetchUserStats = async () => {
      try {
        const snap = await getDocs(collection(db, "users"));
        let students = 0;
        let staff = 0;
        let alumni = 0;
        let pending = 0;

        snap.forEach((d) => {
          const u = d.data();
          const s = (u.status || "").toLowerCase().trim();
          if (s === "pending" || s === "pending_approval" || u.approved === false || u.role === "pending") {
            pending++;
          } else {
            if (u.role === "student") students++;
            if (u.role === "staff" || u.role === "non_teaching") staff++;
            if (u.role === "alumni") alumni++;
          }
        });

        setStats({
          students,
          staff,
          alumni,
          pendingApprovals: pending,
          loading: false
        });
      } catch (err) {
        console.error("Error loading admin overview stats:", err);
        setStats((prev) => ({ ...prev, loading: false }));
      }
    };
    fetchUserStats();

    // 2. Real-Time Announcements Feed
    const qPosts = query(collection(db, "feed_posts"), orderBy("timestamp", "desc"));
    const unsubPosts = onSnapshot(qPosts, (snap) => {
      setRecentAnnouncements(snap.docs.slice(0, 3).map((d) => ({ id: d.id, ...d.data() })));
    });

    // 3. Real-Time Upcoming Events & Meetups
    const qEvents = query(collection(db, "school_events"), orderBy("dateStr", "asc"));
    const unsubEvents = onSnapshot(qEvents, (snap) => {
      const allEvents = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      const activeUpcoming = allEvents.filter((e) => e.status !== "Completed" && e.status !== "Cancelled");
      setUpcomingEvents(activeUpcoming.slice(0, 3));
    });

    return () => {
      unsubConfig();
      unsubPosts();
      unsubEvents();
    };
  }, []);

  const formattedName = getFirstName(profile?.name || "Administrator");

  return (
    <div className="space-y-6 animate-in fade-in pb-12">
      {/* ADMINISTRATIVE MASTHEAD */}
      <section className="academic-masthead p-5 sm:p-6">
        <div className="absolute inset-0 bg-academic-pattern opacity-45 pointer-events-none" aria-hidden="true" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-300">
                Administrative Control Console
              </span>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white/10 border border-gold-400/35 text-[11px] font-semibold text-gold-100 tabular-nums">
                <ShieldCheck size={12} className="text-gold-300 shrink-0" />
                Academic Year {academicYear}
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-[1.75rem] font-semibold tracking-tight text-white leading-tight">
              {greeting}, {formattedName}
            </h1>
            <p className="text-sm text-slate-200/90 max-w-2xl leading-relaxed">
              {FEES_ENABLED
                ? "Oversee user accounts, targeted campus circulars, scheduled events, and academic fee structures."
                : "Oversee user accounts, targeted campus circulars, and school-wide assemblies and events."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTab("users")}
              className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-md bg-white/10 hover:bg-white/20 border border-white/25 text-white text-xs font-semibold transition-colors tabular-nums"
            >
              <UserCog size={15} />
              Approvals ({stats.pendingApprovals})
            </button>
            <button
              type="button"
              onClick={() => setTab("timeline")}
              className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-md bg-white hover:bg-gold-50 text-navy-900 text-xs font-semibold shadow-sm transition-colors"
            >
              <Megaphone size={15} />
              Broadcast Circular / Event
            </button>
          </div>
        </div>
      </section>

      {/* EXECUTIVE KPI ROW */}
      {stats.loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => <SkeletonCard key={i} lines={1} />)}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            label="Enrolled Students"
            value={stats.students}
            icon={Users}
            tone="navy"
            onClick={() => setTab("global_directory")}
            meta="Active student accounts"
          />
          <StatCard
            label="Teaching & Campus Staff"
            value={stats.staff}
            icon={BookOpen}
            tone="emerald"
            onClick={() => setTab("teacher_oversight")}
            meta="Faculty & operations"
          />
          <StatCard
            label="Alumni Network"
            value={stats.alumni}
            icon={Users}
            tone="sky"
            onClick={() => setTab("global_directory")}
            meta="Verified graduates"
          />
          <StatCard
            label="Pending Approvals"
            value={stats.pendingApprovals}
            icon={ShieldAlert}
            tone={stats.pendingApprovals > 0 ? "amber" : "emerald"}
            onClick={() => setTab("users")}
            meta={stats.pendingApprovals > 0 ? "Action required" : "All registrations reviewed"}
          />
        </div>
      )}

      {/* QUICK SHORTCUTS */}
      <div className={`grid gap-3.5 ${FEES_ENABLED ? "grid-cols-2 md:grid-cols-4" : "grid-cols-1 sm:grid-cols-3"}`}>
        <QuickTile
          icon={UserCog}
          tone="indigo"
          title="Pending Approvals"
          subtitle="Verify new registrations"
          onClick={() => setTab("users")}
        />
        <QuickTile
          icon={Users}
          tone="sky"
          title="Global Directory"
          subtitle="Students & alumni records"
          onClick={() => setTab("global_directory")}
        />
        {FEES_ENABLED && (
          <QuickTile
            icon={CreditCard}
            tone="emerald"
            title="Fee Tracking"
            subtitle="Balances & term structures"
            onClick={() => setTab("financials")}
          />
        )}
        <QuickTile
          icon={CalendarDays}
          tone="amber"
          title="Events & Circulars"
          subtitle="Campus timeline & notices"
          onClick={() => setTab("timeline")}
        />
      </div>

      {/* REAL-TIME FEEDS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Scheduled Events & Meetups */}
        <section className="surface-card p-5 sm:p-6 space-y-4">
          <div className="flex justify-between items-center border-b border-slate-200/80 dark:border-slate-800 pb-3.5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <CalendarDays size={16} />
              </div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Scheduled Meetups &amp; Events
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setTab("timeline")}
              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
            >
              Manage <ArrowUpRight size={13} />
            </button>
          </div>

          {upcomingEvents.length === 0 ? (
            <EmptyState
              compact
              icon={CalendarDays}
              title="No upcoming events"
              description="Schedule a reunion, webinar, or school event from the Timeline."
            />
          ) : (
            <div className="space-y-2.5">
              {upcomingEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="p-3.5 rounded-lg bg-slate-50/70 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge tone="indigo">{ev.type}</StatusBadge>
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatDate(ev.dateStr)}
                    </span>
                  </div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{ev.title}</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={12} className="text-amber-500 shrink-0" /> {ev.location}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock size={12} className="text-indigo-500 shrink-0" /> {ev.timeStr}
                    </span>
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Live Broadcast Circulars */}
        <section className="surface-card p-5 sm:p-6 space-y-4">
          <div className="flex justify-between items-center border-b border-slate-200/80 dark:border-slate-800 pb-3.5">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-violet-50 dark:bg-violet-500/15 text-violet-600 dark:text-violet-400 flex items-center justify-center">
                <Megaphone size={16} />
              </div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Active Campus Circulars
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setTab("timeline")}
              className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
            >
              View All <ArrowUpRight size={13} />
            </button>
          </div>

          {recentAnnouncements.length === 0 ? (
            <EmptyState
              compact
              icon={Megaphone}
              title="No announcements yet"
              description="Broadcast a campus circular to notify students, faculty, or alumni."
            />
          ) : (
            <div className="space-y-2.5">
              {recentAnnouncements.map((post) => (
                <div
                  key={post.id}
                  className="p-3.5 rounded-lg bg-slate-50/70 dark:bg-slate-950/50 border border-slate-200/70 dark:border-slate-800 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge tone="slate">
                      Target: {post.targetRole === "all" ? "Everyone" : `${post.targetRole}s`}
                    </StatusBadge>
                    <StatusBadge
                      tone={
                        post.priority === "Urgent Alert"
                          ? "rose"
                          : post.priority === "High Priority"
                          ? "amber"
                          : "indigo"
                      }
                    >
                      {post.priority || "Normal"}
                    </StatusBadge>
                  </div>
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">{post.title}</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">{post.content}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

const TILE_TONES = {
  indigo: "bg-navy-50 text-navy-700 ring-1 ring-inset ring-navy-600/15 dark:bg-navy-500/20 dark:text-navy-300 dark:ring-navy-400/25",
  sky: "bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-600/15 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-400/25",
  emerald: "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/15 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-400/25",
  amber: "bg-gold-50 text-gold-700 ring-1 ring-inset ring-gold-600/20 dark:bg-gold-500/15 dark:text-gold-300 dark:ring-gold-400/25",
};

function QuickTile({ icon: Icon, tone, title, subtitle, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="surface-card p-4 text-left flex items-center gap-3.5 hover:border-navy-400 dark:hover:border-navy-500 transition-colors group"
    >
      <div className={`w-10 h-10 rounded-md flex items-center justify-center shrink-0 ${TILE_TONES[tone] || TILE_TONES.indigo}`}>
        <Icon size={18} />
      </div>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-navy-700 dark:group-hover:text-navy-300 truncate transition-colors">
          {title}
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{subtitle}</p>
      </div>
    </button>
  );
}
