import React, { useState, useEffect } from "react";
import {
  collection,
  query,
  orderBy,
  onSnapshot,
  addDoc,
  updateDoc,
  doc,
  serverTimestamp,
  where,
} from "firebase/firestore";
import {
  Briefcase,
  Megaphone,
  ClipboardCheck,
  Wrench,
  CalendarDays,
  Clock,
  CheckCircle2,
  Plus,
  Check,
  MapPin,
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
import { getTimeGreeting, getFirstName, formatDate, formatRelativeTime } from "../../lib/format";
import { useNotifications } from "../../contexts/NotificationContext";
import { getLocalDateStr } from "../../lib/proxyEngine";

const DEFAULT_ROUTINE_TASKS = [
  {
    id: "task_1",
    title: "Morning Campus Unlock & Security Check",
    area: "Main Gates & Ground Floor",
    time: "07:00 AM",
    priority: "High",
  },
  {
    id: "task_2",
    title: "Drinking Water Tank & Cooler Inspection",
    area: "Floors 1 & 2",
    time: "09:30 AM",
    priority: "Medium",
  },
  {
    id: "task_3",
    title: "Mid-day Restroom Sanitization Review",
    area: "All Wings",
    time: "01:00 PM",
    priority: "High",
  },
  {
    id: "task_4",
    title: "Electricity Mains & AV Room Lockdown",
    area: "Admin & Classrooms",
    time: "05:00 PM",
    priority: "High",
  },
];

const TICKET_PRIORITY_TONE = {
  Urgent: "rose",
  High: "rose",
  Medium: "amber",
  Low: "slate",
};

export default function NonTeachingOverview({ profile }) {
  const { pushToast } = useNotifications();
  const [activeTab, setActiveTab] = useState("duties");

  const [announcements, setAnnouncements] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  const [myAttendance, setMyAttendance] = useState(null);
  const [attendanceId, setAttendanceId] = useState(null);
  const [loadingAttendance, setLoadingAttendance] = useState(true);

  const [showTicketModal, setShowTicketModal] = useState(false);
  const [ticketForm, setTicketForm] = useState({
    title: "",
    category: "Electrical",
    location: "Class 4 Wing",
    priority: "Medium",
    description: "",
  });
  const [submittingTicket, setSubmittingTicket] = useState(false);

  const [showTaskModal, setShowTaskModal] = useState(false);
  const [taskForm, setTaskForm] = useState({
    title: "",
    area: "Campus Grounds",
    time: "10:00 AM",
    priority: "Normal",
  });
  const [submittingTask, setSubmittingTask] = useState(false);

  const greeting = getTimeGreeting();
  const formattedName = getFirstName(profile?.name || "Staff Member");

  useEffect(() => {
    const qFeed = query(collection(db, "feed_posts"), orderBy("timestamp", "desc"));
    const unsubFeed = onSnapshot(
      qFeed,
      (snap) => {
        const allPosts = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        const relevant = allPosts.filter(
          (p) =>
            !p.targetRole ||
            p.targetRole === "all" ||
            p.targetRole === "non_teaching"
        );
        setAnnouncements(relevant);
      },
      (err) => console.error("Feed listener error:", err)
    );

    const qEvents = query(collection(db, "school_events"), orderBy("dateStr", "asc"));
    const unsubEvents = onSnapshot(
      qEvents,
      (snap) => {
        const allEvents = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        const relevantEvents = allEvents.filter(
          (e) =>
            !e.targetAudience ||
            e.targetAudience === "all" ||
            e.targetAudience === "non_teaching" ||
            e.targetAudience === "staff"
        );
        setEvents(relevantEvents);
      },
      (err) => console.error("Events listener error:", err)
    );

    const qTickets = query(
      collection(db, "maintenance_tickets"),
      orderBy("timestamp", "desc")
    );
    const unsubTickets = onSnapshot(
      qTickets,
      (snap) => {
        setTickets(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      (err) => {
        console.error("Tickets listener error:", err);
        setLoading(false);
      }
    );

    const today = getLocalDateStr();
    const qTasks = query(collection(db, "staff_tasks"), where("dateStr", "==", today));
    const unsubTasks = onSnapshot(
      qTasks,
      (snap) => {
        if (!snap.empty) {
          setTasks(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        } else {
          setTasks(DEFAULT_ROUTINE_TASKS.map((t) => ({ ...t, completed: false })));
        }
      },
      (err) => console.error("Tasks listener error:", err)
    );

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
          setMyAttendance(record.data().status || "System Logged");
        } else {
          setAttendanceId(null);
          setMyAttendance(null);
        }
        setLoadingAttendance(false);
      },
      (err) => {
        console.error("Duty attendance listener error:", err);
        setLoadingAttendance(false);
      }
    );

    return () => {
      unsubFeed();
      unsubEvents();
      unsubTickets();
      unsubTasks();
      unsubAtt();
    };
  }, [profile.uid]);

  const markMyAttendance = async (status) => {
    try {
      const today = getLocalDateStr();
      if (attendanceId) {
        await updateDoc(doc(db, "teacher_attendance", attendanceId), { status });
      } else {
        await addDoc(collection(db, "teacher_attendance"), {
          teacherUid: profile.uid,
          teacherName: profile.name,
          dateStr: today,
          status: status,
          timestamp: serverTimestamp(),
        });
      }
      pushToast(
        "Duty Status Logged",
        `Marked as ${status} for today's operational shift.`,
        "success"
      );
    } catch (err) {
      console.error(err);
      pushToast("Error", "Could not record duty status.", "error");
    }
  };

  const toggleTaskStatus = async (task) => {
    try {
      if (task.id.startsWith("task_")) {
        const today = getLocalDateStr();
        await addDoc(collection(db, "staff_tasks"), {
          title: task.title,
          area: task.area,
          time: task.time,
          priority: task.priority,
          completed: true,
          completedBy: profile.name,
          dateStr: today,
          timestamp: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, "staff_tasks", task.id), {
          completed: !task.completed,
        });
      }
      pushToast("Task Updated", "Daily duty progress saved.", "info");
    } catch (err) {
      console.error(err);
    }
  };

  const handleAddTask = async (e) => {
    e.preventDefault();
    if (!taskForm.title.trim()) return;
    setSubmittingTask(true);
    try {
      const today = getLocalDateStr();
      await addDoc(collection(db, "staff_tasks"), {
        ...taskForm,
        completed: false,
        createdBy: profile.name,
        dateStr: today,
        timestamp: serverTimestamp(),
      });
      pushToast("Duty Added", "New assignment added to today's roster.", "success");
      setTaskForm({
        title: "",
        area: "Campus Grounds",
        time: "10:00 AM",
        priority: "Normal",
      });
      setShowTaskModal(false);
    } catch (err) {
      pushToast("Error", "Could not add task.", "error");
    } finally {
      setSubmittingTask(false);
    }
  };

  const handleCreateTicket = async (e) => {
    e.preventDefault();
    if (!ticketForm.title.trim()) return;
    setSubmittingTicket(true);
    try {
      await addDoc(collection(db, "maintenance_tickets"), {
        ...ticketForm,
        status: "Open",
        reportedBy: profile.name,
        reportedByUid: profile.uid,
        timestamp: serverTimestamp(),
      });
      pushToast(
        "Ticket Raised",
        "Maintenance issue reported to campus facilities.",
        "success"
      );
      setTicketForm({
        title: "",
        category: "Electrical",
        location: "Class 4 Wing",
        priority: "Medium",
        description: "",
      });
      setShowTicketModal(false);
    } catch (err) {
      pushToast("Error", "Could not file ticket.", "error");
    } finally {
      setSubmittingTicket(false);
    }
  };

  const updateTicketStatus = async (ticketId, nextStatus) => {
    try {
      await updateDoc(doc(db, "maintenance_tickets", ticketId), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
        lastUpdatedBy: profile.name,
      });
      pushToast("Ticket Updated", `Status changed to ${nextStatus}.`, "success");
    } catch (err) {
      pushToast("Error", "Failed to update ticket status.", "error");
    }
  };

  const completedTasksCount = tasks.filter((t) => t.completed).length;
  const openTicketsCount = tickets.filter((t) => t.status !== "Resolved").length;

  const kanbanColumns = [
    {
      key: "Open",
      title: "Open / Reported",
      tone: "rose",
      items: tickets.filter(
        (t) => t.status !== "In Progress" && t.status !== "Resolved"
      ),
    },
    {
      key: "In Progress",
      title: "In Progress",
      tone: "sky",
      items: tickets.filter((t) => t.status === "In Progress"),
    },
    {
      key: "Resolved",
      title: "Resolved",
      tone: "emerald",
      items: tickets.filter((t) => t.status === "Resolved"),
    },
  ];

  const navTabs = [
    { id: "duties", label: "Daily Duty Checklist", icon: ClipboardCheck },
    { id: "tickets", label: `Facility Helpdesk (${openTicketsCount})`, icon: Wrench },
    { id: "events", label: `Event Setups (${events.length})`, icon: CalendarDays },
    { id: "feed", label: "School Notices", icon: Megaphone },
  ];

  return (
    <div className="space-y-6 animate-in fade-in pb-16">
      {/* CAMPUS OPERATIONS MASTHEAD */}
      <section className="academic-masthead p-5 sm:p-6">
        <div className="absolute inset-0 bg-academic-pattern opacity-45 pointer-events-none" aria-hidden="true" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-300">
                Campus Operations &amp; Facilities
              </span>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white/10 border border-gold-400/35 text-[11px] font-semibold text-gold-100">
                <Briefcase size={12} className="text-gold-300 shrink-0" />
                GES Operations &amp; Facilities Hub
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-[1.75rem] font-semibold tracking-tight text-white leading-tight">
              {greeting}, {formattedName}
            </h1>
            <p className="text-sm text-slate-200/90 max-w-2xl leading-relaxed">
              Manage daily shift routines, facility maintenance tickets, campus inspections, and event setups.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowTaskModal(true)}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-md bg-white/10 hover:bg-white/20 border border-white/25 text-white text-xs font-semibold transition-colors"
            >
              <Plus size={14} /> Log Shift Assignment
            </button>
            <button
              type="button"
              onClick={() => setShowTicketModal(true)}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-md bg-crimson-600 hover:bg-crimson-700 text-white text-xs font-semibold shadow-sm transition-colors"
            >
              <Wrench size={14} /> Report Issue
            </button>
          </div>
        </div>
      </section>

      {/* DAILY DUTY PUNCH BAR */}
      <div className="surface-card p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-l-[3px] border-l-navy-600 dark:border-l-gold-400">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-lg bg-navy-50 dark:bg-navy-500/20 border border-navy-200/80 dark:border-navy-700/60 text-navy-700 dark:text-navy-300 flex items-center justify-center shrink-0">
            <Clock size={20} />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Duty Punch Status
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {new Date().toLocaleDateString("en-IN", {
                weekday: "long",
                month: "short",
                day: "numeric",
              })}
            </p>
          </div>
        </div>

        <div className="w-full sm:w-auto flex justify-end">
          {loadingAttendance ? (
            <SkeletonBlock className="h-10 w-44" />
          ) : myAttendance === "Present" ? (
            <StatusBadge tone="emerald" icon={CheckCircle2} size="md">
              On Duty (Punched In)
            </StatusBadge>
          ) : (
            <button
              type="button"
              onClick={() => markMyAttendance("Present")}
              className="w-full sm:w-auto h-10 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
            >
              <CheckCircle2 size={15} /> Punch In for Shift
            </button>
          )}
        </div>
      </div>

      {/* METRICS ROW */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Today's Tasks"
          value={`${completedTasksCount} / ${tasks.length}`}
          icon={ClipboardCheck}
          tone="indigo"
          meta="Shift checklist"
          onClick={() => setActiveTab("duties")}
        />
        <StatCard
          label="Open Tickets"
          value={openTicketsCount}
          loading={loading}
          icon={Wrench}
          tone={openTicketsCount > 0 ? "rose" : "emerald"}
          meta="Needs resolution"
          onClick={() => setActiveTab("tickets")}
        />
        <StatCard
          label="Shift Hours"
          value="07:00 – 17:30"
          icon={Clock}
          tone="slate"
          meta="Standard facility hours"
        />
        <StatCard
          label="Scheduled Setups"
          value={events.length}
          icon={MapPin}
          tone="emerald"
          meta="Campus logistics"
          onClick={() => setActiveTab("events")}
        />
      </div>

      {/* NAVIGATION TABS */}
      <div
        role="tablist"
        aria-label="Operations sections"
        className="flex bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1 rounded-xl overflow-x-auto scroll-thin gap-1"
      >
        {navTabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(t.id)}
              className={`flex-1 min-w-[140px] h-9 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-shadow ${
                active
                  ? "bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-2xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <Icon size={14} /> {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: DAILY DUTY CHECKLIST */}
      {activeTab === "duties" && (
        <div className="surface-card p-5 md:p-6 space-y-5 animate-in fade-in">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <ClipboardCheck className="text-indigo-600 dark:text-indigo-400" size={18} />
                Operational Roster &amp; Routine
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Tap assignments to check them off as you complete them
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowTaskModal(true)}
              className="btn-secondary h-9 text-xs"
            >
              <Plus size={14} /> Add Custom Task
            </button>
          </div>

          <div className="space-y-2.5">
            {tasks.map((task) => (
              <button
                key={task.id}
                type="button"
                onClick={() => toggleTaskStatus(task)}
                aria-pressed={Boolean(task.completed)}
                className={`w-full text-left p-4 rounded-xl border transition-colors flex items-center justify-between gap-4 min-h-[64px] ${
                  task.completed
                    ? "bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/60"
                    : "surface-subtle hover:border-indigo-300 dark:hover:border-indigo-700"
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                      task.completed
                        ? "bg-emerald-600 text-white"
                        : "bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-transparent"
                    }`}
                  >
                    <Check size={15} />
                  </span>
                  <div className="min-w-0">
                    <h4
                      className={`font-semibold text-sm truncate ${
                        task.completed
                          ? "text-slate-400 dark:text-slate-500 line-through"
                          : "text-slate-900 dark:text-white"
                      }`}
                    >
                      {task.title}
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-0.5 tabular-nums">
                      <span>{task.area}</span> • <span>{task.time}</span>
                    </p>
                  </div>
                </div>

                <div className="shrink-0 flex items-center gap-2">
                  {task.priority && (
                    <StatusBadge
                      tone={
                        task.priority === "High"
                          ? "amber"
                          : task.priority === "Medium"
                          ? "sky"
                          : "slate"
                      }
                    >
                      {task.priority}
                    </StatusBadge>
                  )}
                  <StatusBadge tone={task.completed ? "emerald" : "slate"} dot>
                    {task.completed ? "Done" : "Pending"}
                  </StatusBadge>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: KANBAN FACILITY HELPDESK */}
      {activeTab === "tickets" && (
        <div className="space-y-5 animate-in fade-in">
          <div className="surface-card p-5 md:p-6 flex flex-col sm:flex-row justify-between sm:items-center gap-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Wrench className="text-rose-600 dark:text-rose-400" size={18} />
                Facility Maintenance Board
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Track and transition reported campus infrastructure tickets across statuses
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowTicketModal(true)}
              className="h-10 px-4 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0"
            >
              <Plus size={15} /> Open New Ticket
            </button>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <SkeletonCard lines={3} />
              <SkeletonCard lines={3} />
              <SkeletonCard lines={3} />
            </div>
          ) : tickets.length === 0 ? (
            <div className="surface-card p-8">
              <EmptyState
                icon={CheckCircle2}
                title="All campus facilities in order"
                description="No maintenance tickets have been filed yet."
                action={
                  <button
                    type="button"
                    onClick={() => setShowTicketModal(true)}
                    className="btn-secondary h-9 text-xs"
                  >
                    File Maintenance Ticket
                  </button>
                }
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
              {kanbanColumns.map((col) => (
                <div key={col.key} className="surface-card p-4 space-y-3">
                  <div className="flex items-center justify-between pb-2.5 border-b border-slate-100 dark:border-slate-800">
                    <StatusBadge tone={col.tone} dot size="md">
                      {col.title}
                    </StatusBadge>
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                      {col.items.length}
                    </span>
                  </div>

                  {col.items.length === 0 ? (
                    <div className="surface-subtle rounded-lg p-6 text-center text-xs text-slate-400 dark:text-slate-500">
                      No tickets in {col.key}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {col.items.map((ticket) => {
                        const isResolved = ticket.status === "Resolved";
                        const isInProgress = ticket.status === "In Progress";

                        return (
                          <div
                            key={ticket.id}
                            className="surface-subtle rounded-xl p-4 flex flex-col justify-between gap-3"
                          >
                            <div className="space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-1.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <StatusBadge
                                    tone={TICKET_PRIORITY_TONE[ticket.priority] || "slate"}
                                  >
                                    {ticket.priority || "Medium"}
                                  </StatusBadge>
                                  <StatusBadge tone="indigo">
                                    {ticket.category || "General"}
                                  </StatusBadge>
                                </div>
                                <span className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                                  {formatRelativeTime(ticket.timestamp)}
                                </span>
                              </div>

                              <h4 className="font-semibold text-slate-900 dark:text-white text-sm">
                                {ticket.title}
                              </h4>
                              <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                                <MapPin size={12} /> {ticket.location}
                              </p>

                              {ticket.description && (
                                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-200/70 dark:border-slate-800">
                                  {ticket.description}
                                </p>
                              )}
                            </div>

                            <div className="pt-2.5 border-t border-slate-200/70 dark:border-slate-700/70 flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                By: {ticket.reportedBy}
                              </span>

                              <div className="flex items-center gap-1.5">
                                {!isResolved && !isInProgress && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateTicketStatus(ticket.id, "In Progress")
                                    }
                                    className="px-2.5 h-8 bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 text-sky-700 dark:text-sky-300 border border-sky-200/70 dark:border-sky-800/60 rounded-lg text-xs font-semibold transition-colors"
                                  >
                                    Start Work
                                  </button>
                                )}
                                {!isResolved && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateTicketStatus(ticket.id, "Resolved")
                                    }
                                    className="px-2.5 h-8 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-colors"
                                  >
                                    Mark Fixed
                                  </button>
                                )}
                                {isResolved && (
                                  <button
                                    type="button"
                                    onClick={() => updateTicketStatus(ticket.id, "Open")}
                                    className="btn-secondary h-8 px-2.5 text-xs"
                                  >
                                    Re-Open
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: EVENT SETUPS & LOGISTICS */}
      {activeTab === "events" && (
        <div className="animate-in fade-in">
          {events.length === 0 ? (
            <div className="surface-card p-8">
              <EmptyState
                icon={CalendarDays}
                title="No Event Setups Scheduled"
                description="Setup logistics and equipment instructions for assemblies and exams will appear here."
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {events.map((ev) => (
                <div key={ev.id} className="surface-card p-5 md:p-6 space-y-3.5">
                  <div className="flex justify-between items-start gap-2">
                    <StatusBadge tone="amber">{ev.type || "Logistics Setup"}</StatusBadge>
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatDate(ev.dateStr)} • {ev.timeStr}
                    </span>
                  </div>

                  <h4 className="text-base font-semibold text-slate-900 dark:text-white">
                    {ev.title}
                  </h4>

                  {ev.description && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed surface-subtle p-3.5 rounded-lg">
                      {ev.description}
                    </p>
                  )}

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                    <span className="flex items-center gap-1.5 truncate max-w-[220px]">
                      <MapPin size={14} className="text-indigo-500 shrink-0" />
                      {ev.location}
                    </span>
                    <StatusBadge
                      tone={
                        ev.status === "Upcoming"
                          ? "emerald"
                          : ev.status === "In Progress"
                          ? "sky"
                          : "slate"
                      }
                    >
                      {ev.status}
                    </StatusBadge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: OFFICIAL CAMPUS ANNOUNCEMENTS */}
      {activeTab === "feed" && (
        <div className="surface-card p-5 md:p-6 space-y-4 animate-in fade-in">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Megaphone className="text-indigo-600 dark:text-indigo-400" size={18} />
              Campus Notices &amp; Announcements
            </h3>
          </div>
          {announcements.length === 0 ? (
            <EmptyState
              compact
              icon={Megaphone}
              title="No announcements yet"
              description="School-wide notices will show up here."
            />
          ) : (
            <div className="space-y-3">
              {announcements.map((post) => (
                <div key={post.id} className="surface-subtle rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge tone="indigo">{post.category || "General"}</StatusBadge>
                    <span className="text-xs text-slate-400 dark:text-slate-500 tabular-nums">
                      {formatRelativeTime(post.timestamp)}
                    </span>
                  </div>
                  <h4 className="font-semibold text-slate-900 dark:text-white text-sm">
                    {post.title}
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                    {post.content}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODAL 1: CREATE MAINTENANCE TICKET */}
      <ModalShell
        open={showTicketModal}
        onClose={() => !submittingTicket && setShowTicketModal(false)}
        maxWidth="md"
        title="File Maintenance Ticket"
        description="Report an electrical, plumbing, furniture, or AV/IT facility issue."
        icon={
          <div className="w-9 h-9 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <Wrench size={18} />
          </div>
        }
        footer={
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setShowTicketModal(false)}
              disabled={submittingTicket}
              className="btn-secondary h-10 text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="nt-ticket-form"
              disabled={submittingTicket}
              className="h-10 px-4 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold transition-colors"
            >
              {submittingTicket ? "Submitting..." : "Submit Ticket"}
            </button>
          </div>
        }
      >
        <form id="nt-ticket-form" onSubmit={handleCreateTicket} className="space-y-4">
          <div>
            <label htmlFor="nt-ticket-title" className="block card-label mb-1.5">
              Issue Summary
            </label>
            <input
              id="nt-ticket-title"
              type="text"
              placeholder="e.g. Fan making loud noise, Water tap leaking"
              value={ticketForm.title}
              onChange={(e) => setTicketForm({ ...ticketForm, title: e.target.value })}
              className="control-input"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="nt-ticket-cat" className="block card-label mb-1.5">
                Category
              </label>
              <select
                id="nt-ticket-cat"
                value={ticketForm.category}
                onChange={(e) =>
                  setTicketForm({ ...ticketForm, category: e.target.value })
                }
                className="control-input cursor-pointer"
              >
                <option value="Electrical" className="bg-white dark:bg-slate-900">
                  Electrical / Lighting
                </option>
                <option value="Plumbing" className="bg-white dark:bg-slate-900">
                  Plumbing / Water
                </option>
                <option value="Furniture" className="bg-white dark:bg-slate-900">
                  Desk / Bench / Door
                </option>
                <option value="Cleaning" className="bg-white dark:bg-slate-900">
                  Sanitization / Cleaning
                </option>
                <option value="AV & IT" className="bg-white dark:bg-slate-900">
                  Projector / Smartboard / Audio
                </option>
              </select>
            </div>

            <div>
              <label htmlFor="nt-ticket-pri" className="block card-label mb-1.5">
                Priority
              </label>
              <select
                id="nt-ticket-pri"
                value={ticketForm.priority}
                onChange={(e) =>
                  setTicketForm({ ...ticketForm, priority: e.target.value })
                }
                className="control-input cursor-pointer"
              >
                <option value="Low" className="bg-white dark:bg-slate-900">
                  Low (Routine)
                </option>
                <option value="Medium" className="bg-white dark:bg-slate-900">
                  Medium
                </option>
                <option value="Urgent" className="bg-white dark:bg-slate-900">
                  Urgent (Immediate Attention)
                </option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="nt-ticket-loc" className="block card-label mb-1.5">
              Specific Location / Room
            </label>
            <input
              id="nt-ticket-loc"
              type="text"
              placeholder="e.g. Class 4 Room 204, 2nd Floor Girls Restroom"
              value={ticketForm.location}
              onChange={(e) =>
                setTicketForm({ ...ticketForm, location: e.target.value })
              }
              className="control-input"
              required
            />
          </div>

          <div>
            <label htmlFor="nt-ticket-desc" className="block card-label mb-1.5">
              Description / Remarks
            </label>
            <textarea
              id="nt-ticket-desc"
              rows={3}
              placeholder="Additional details regarding the issue..."
              value={ticketForm.description}
              onChange={(e) =>
                setTicketForm({ ...ticketForm, description: e.target.value })
              }
              className="control-input h-24 py-2.5 resize-none"
            />
          </div>
        </form>
      </ModalShell>

      {/* MODAL 2: ADD SHIFT TASK */}
      <ModalShell
        open={showTaskModal}
        onClose={() => !submittingTask && setShowTaskModal(false)}
        maxWidth="sm"
        title="Log Shift Assignment"
        description="Add a new item to today's campus duty checklist."
        icon={
          <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <Plus size={18} />
          </div>
        }
        footer={
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setShowTaskModal(false)}
              disabled={submittingTask}
              className="btn-secondary h-10 text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="nt-task-form"
              disabled={submittingTask}
              className="btn-primary h-10 text-xs"
            >
              {submittingTask ? "Saving..." : "Add to Roster"}
            </button>
          </div>
        }
      >
        <form id="nt-task-form" onSubmit={handleAddTask} className="space-y-4">
          <div>
            <label htmlFor="nt-task-title" className="block card-label mb-1.5">
              Assignment Title
            </label>
            <input
              id="nt-task-title"
              type="text"
              placeholder="e.g. Receive Exam Paper Bundles from Office"
              value={taskForm.title}
              onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
              className="control-input"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="nt-task-area" className="block card-label mb-1.5">
                Campus Area
              </label>
              <input
                id="nt-task-area"
                type="text"
                placeholder="e.g. Principal Office"
                value={taskForm.area}
                onChange={(e) => setTaskForm({ ...taskForm, area: e.target.value })}
                className="control-input"
                required
              />
            </div>

            <div>
              <label htmlFor="nt-task-time" className="block card-label mb-1.5">
                Scheduled Time
              </label>
              <input
                id="nt-task-time"
                type="text"
                placeholder="e.g. 11:30 AM"
                value={taskForm.time}
                onChange={(e) => setTaskForm({ ...taskForm, time: e.target.value })}
                className="control-input tabular-nums"
                required
              />
            </div>
          </div>
        </form>
      </ModalShell>
    </div>
  );
}
