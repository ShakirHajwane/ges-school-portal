import React, { useState, useEffect, useMemo } from "react";
import {
  collection,
  addDoc,
  serverTimestamp,
  query,
  where,
  orderBy,
  onSnapshot,
  doc,
  updateDoc,
} from "firebase/firestore";
import {
  BookOpenCheck,
  Edit,
  Plus,
  CheckCircle2,
  History,
  FileText,
  Check,
  Minus,
  Clock,
  CalendarDays,
  Users,
  BookMarked,
  Eye,
  Save,
  AlertCircle,
  ClipboardCheck,
} from "lucide-react";
import { db, CLASSES } from "../../firebase";
import { useNotifications } from "../../contexts/NotificationContext";
import {
  PageHeader,
  StatCard,
  StatusBadge,
  EmptyState,
  SkeletonCard,
  ModalShell,
} from "../ui";
import { formatDate } from "../../lib/format";
import { getSubjectsForClass } from "../../lib/timetableData";
import { getLocalDateStr, getDayNameFromDateStr } from "../../lib/proxyEngine";

const DIVISIONS = ["None", "A", "B", "C", "D"];

const PERIODS = [
  "Lecture 1",
  "Lecture 2",
  "Lecture 3",
  "Lecture 4",
  "Lecture 5",
  "Lecture 6",
  "Lecture 7",
  "Lecture 8",
  "Zero Period",
  "Extra Curricular",
];

const METHODOLOGIES = [
  "Interactive Lecture",
  "Practical / Hands-on",
  "Activity-Based",
  "Demonstration",
  "Group Discussion",
  "Question-Answer Drill",
  "Problem Solving",
];

const COMMON_AIDS = [
  "Textbook / Notebook",
  "Smartboard / Projector",
  "Charts / Flashcards",
  "Physical Models / Props",
  "Drawing / Art Kit",
  "Lab Apparatus",
  "Worksheet",
];

export default function TeacherDailyLogs({ profile }) {
  const { pushToast } = useNotifications();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  // Form State
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState(null);

  // Detailed View Modal
  const [viewingLog, setViewingLog] = useState(null);

  // Helper: Retrieve subjects officially assigned to this teacher for a specific class
  const getTeacherAssignedSubjectsForClass = (targetCls) => {
    if (!targetCls || !Array.isArray(profile?.teachingAssignments)) return [];
    return profile.teachingAssignments
      .filter((item) => item.class === targetCls)
      .map((item) => item.subject)
      .filter(Boolean);
  };

  // Helper: Resolve subjects dropdown.
  // If teacher is assigned subjects for targetCls -> show ONLY those subjects (auto-assigned).
  // If teacher is NOT assigned (proxy, covering, extra lecture) -> show ALL subjects for that class!
  const resolveAvailableSubjectsForClass = (targetCls) => {
    const assigned = getTeacherAssignedSubjectsForClass(targetCls);
    if (assigned.length > 0) {
      return Array.from(new Set(assigned));
    }
    return getSubjectsForClass(targetCls);
  };

  const defaultInitialClass = useMemo(() => {
    if (profile?.classAssigned && profile.classAssigned !== "None") {
      return profile.classAssigned;
    }
    if (Array.isArray(profile?.teachingAssignments) && profile.teachingAssignments.length > 0) {
      return profile.teachingAssignments[0].class;
    }
    return CLASSES[4] || "Class 1";
  }, [profile]);

  const initialSubjectsList = resolveAvailableSubjectsForClass(defaultInitialClass);

  const [formData, setFormData] = useState({
    logDate: getLocalDateStr(),
    period: "Lecture 1",
    targetClass: defaultInitialClass,
    division: "None",
    subject: initialSubjectsList[0] || "General",
    chapterName: "",
    contentBreakup: "",
    activity: "",
    methodology: "Interactive Lecture",
    learningAids: "",
    usedDigitalTool: false,
    valuesExtracted: "",
    contentOutcomes: "",
    evaluation: "",
    homeworkAssigned: false,
    assignment: "",
  });

  const currentAvailableSubjects = resolveAvailableSubjectsForClass(formData.targetClass);
  const isCurrentlyAssignedClass = getTeacherAssignedSubjectsForClass(formData.targetClass).length > 0;

  // Realtime logs listener
  useEffect(() => {
    const q = query(
      collection(db, "teacher_logs"),
      where("teacherUid", "==", profile.uid),
      orderBy("logDate", "desc")
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setLogs(list);
        setLoading(false);
      },
      (err) => {
        console.error("Logs listener error:", err);
        setLoading(false);
      }
    );

    return () => unsub();
  }, [profile.uid]);

  // Load local draft on mount if exists
  useEffect(() => {
    if (!editingId && !showForm) {
      const savedDraft = localStorage.getItem(`draft_log_${profile.uid}`);
      if (savedDraft) {
        try {
          const parsed = JSON.parse(savedDraft);
          setFormData((prev) => ({ ...prev, ...parsed }));
          setDraftSavedAt(new Date());
        } catch (e) {
          console.warn("Could not parse draft:", e);
        }
      }
    }
  }, [profile.uid, editingId, showForm]);

  // Auto-save draft while filling out a new log entry
  useEffect(() => {
    if (!showForm || editingId) return;
    if (!formData.chapterName && !formData.contentBreakup && !formData.activity && !formData.assignment) return;
    try {
      localStorage.setItem(`draft_log_${profile.uid}`, JSON.stringify(formData));
      setDraftSavedAt(new Date());
    } catch {
      // Ignore storage quota errors
    }
  }, [formData, showForm, editingId, profile.uid]);

  const handleTargetClassChange = (newClass) => {
    const subs = resolveAvailableSubjectsForClass(newClass);
    setFormData((prev) => ({
      ...prev,
      targetClass: newClass,
      subject: subs[0] || "General",
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.chapterName.trim()) {
      pushToast("Required", "Please provide the Chapter/Lesson name.", "error");
      return;
    }

    setSubmitting(true);
    try {
      const dayName = getDayNameFromDateStr(formData.logDate);

      const payload = {
        teacherUid: profile.uid,
        teacherName: profile.name,
        targetClass: formData.targetClass,
        division: formData.division,
        subject: formData.subject,
        period: formData.period,
        logDate: formData.logDate,
        day: dayName,
        chapterName: formData.chapterName.trim(),
        contentBreakup: formData.contentBreakup.trim(),
        activity: formData.activity.trim(),
        methodology: formData.methodology,
        learningAids: formData.learningAids.trim(),
        usedDigitalTool: formData.usedDigitalTool,
        valuesExtracted: formData.valuesExtracted.trim(),
        contentOutcomes: formData.contentOutcomes.trim(),
        evaluation: formData.evaluation.trim(),
        homeworkAssigned: formData.homeworkAssigned,
        assignment: formData.homeworkAssigned ? formData.assignment.trim() : "",
        progress: `${formData.chapterName.trim()}${
          formData.contentBreakup ? ` - ${formData.contentBreakup.trim()}` : ""
        }`,
        lastUpdated: serverTimestamp(),
      };

      if (editingId) {
        await updateDoc(doc(db, "teacher_logs", editingId), payload);
        pushToast("Updated", `Lesson log for ${formData.period} updated securely.`, "success");
      } else {
        payload.timestamp = serverTimestamp();
        payload.dateStr = formData.logDate;
        await addDoc(collection(db, "teacher_logs"), payload);
        pushToast("Logged", `Lesson log for ${formData.period} recorded successfully.`, "success");
        localStorage.removeItem(`draft_log_${profile.uid}`);
      }

      closeForm();
    } catch (err) {
      console.error("Save log error:", err);
      pushToast("Error", "Could not save log entry. Try again.", "error");
    }
    setSubmitting(false);
  };

  const openEditForm = (log) => {
    const targetCls = log.targetClass || defaultInitialClass;
    const subs = resolveAvailableSubjectsForClass(targetCls);

    setFormData({
      logDate: log.logDate || log.dateStr || getLocalDateStr(),
      period: log.period || "Lecture 1",
      targetClass: targetCls,
      division: log.division || "None",
      subject: log.subject || subs[0] || "General",
      chapterName: log.chapterName || log.progress || "",
      contentBreakup: log.contentBreakup || "",
      activity: log.activity || "",
      methodology: log.methodology || "Interactive Lecture",
      learningAids: log.learningAids || "",
      usedDigitalTool: !!log.usedDigitalTool,
      valuesExtracted: log.valuesExtracted || "",
      contentOutcomes: log.contentOutcomes || "",
      evaluation: log.evaluation || "",
      homeworkAssigned: !!log.homeworkAssigned,
      assignment: log.assignment || "",
    });
    setEditingId(log.id);
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setDraftSavedAt(null);
    const resetSubs = resolveAvailableSubjectsForClass(defaultInitialClass);
    setFormData({
      logDate: getLocalDateStr(),
      period: "Lecture 1",
      targetClass: defaultInitialClass,
      division: "None",
      subject: resetSubs[0] || "General",
      chapterName: "",
      contentBreakup: "",
      activity: "",
      methodology: "Interactive Lecture",
      learningAids: "",
      usedDigitalTool: false,
      valuesExtracted: "",
      contentOutcomes: "",
      evaluation: "",
      homeworkAssigned: false,
      assignment: "",
    });
  };

  const appendAid = (aid) => {
    setFormData((prev) => {
      const current = prev.learningAids.trim();
      if (!current) return { ...prev, learningAids: aid };
      if (current.includes(aid)) return prev;
      return { ...prev, learningAids: `${current}, ${aid}` };
    });
  };

  // Summary metrics derived from loaded logs
  const todayStr = getLocalDateStr();
  const todayLogsCount = logs.filter((l) => (l.logDate || l.dateStr) === todayStr).length;
  const homeworkCount = logs.filter((l) => l.homeworkAssigned).length;

  // Group logs by Date
  const groupedLogs = logs.reduce((acc, log) => {
    const date = log.logDate || log.dateStr;
    if (!acc[date]) acc[date] = [];
    acc[date].push(log);
    return acc;
  }, {});

  return (
    <div className="space-y-6 animate-in fade-in pb-12">
      <PageHeader
        title="Daily Lecture Logs"
        subtitle="Official curriculum breakdown matching the physical school logbook replica."
        badge={<StatusBadge tone="indigo">Interactive Lesson Plan</StatusBadge>}
        actions={
          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="btn-primary h-10 text-xs w-full sm:w-auto"
          >
            <Plus size={16} /> Log a Lecture
          </button>
        }
      />

      {/* QUICK METRICS */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Total Logged Periods"
          value={logs.length}
          loading={loading}
          icon={BookOpenCheck}
          tone="indigo"
          meta="All recorded entries"
        />
        <StatCard
          label="Logged Today"
          value={todayLogsCount}
          loading={loading}
          icon={CalendarDays}
          tone="emerald"
          meta={formatDate(todayStr)}
        />
        <StatCard
          label="Homework Assigned"
          value={homeworkCount}
          loading={loading}
          icon={ClipboardCheck}
          tone="amber"
          meta="With student tasks"
        />
      </div>

      {/* TEACHING TIMELINE FEED */}
      <div className="surface-card p-5 md:p-6">
        <div className="flex items-center justify-between gap-2 mb-5 border-b border-slate-100 dark:border-slate-800 pb-3.5">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <History className="text-slate-400 dark:text-slate-500" size={18} />
            My Teaching Timeline
          </h3>
          {draftSavedAt && !showForm && (
            <StatusBadge tone="emerald" icon={Save}>
              Draft Ready
            </StatusBadge>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <SkeletonCard lines={3} />
            <SkeletonCard lines={3} />
          </div>
        ) : Object.keys(groupedLogs).length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No lectures logged yet"
            description="You haven't logged any lectures yet. Tap 'Log a Lecture' to record your first class breakdown."
            action={
              <button
                type="button"
                onClick={() => setShowForm(true)}
                className="btn-primary h-10 text-xs"
              >
                <Plus size={15} /> Log a Lecture
              </button>
            }
          />
        ) : (
          <div className="space-y-8">
            {Object.keys(groupedLogs)
              .sort((a, b) => new Date(b) - new Date(a))
              .map((dateStr) => {
                const dayLogs = groupedLogs[dateStr];
                const dayName = getDayNameFromDateStr(dateStr);

                return (
                  <div key={dateStr} className="space-y-3.5">
                    <div className="sticky top-0 z-10 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm py-2 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <StatusBadge tone="slate" icon={CalendarDays} size="md">
                          {formatDate(dateStr)} • {dayName}
                        </StatusBadge>
                      </div>
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                        {dayLogs.length} {dayLogs.length === 1 ? "Period" : "Periods"}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {dayLogs.map((log) => (
                        <div
                          key={log.id}
                          className="surface-subtle rounded-xl p-4 md:p-5 border-l-[3px] border-l-indigo-500 flex flex-col justify-between gap-3 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors"
                        >
                          <div>
                            <div className="flex justify-between items-start gap-2 mb-3">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                                  <StatusBadge tone="indigo">
                                    {log.period || "Lecture"}
                                  </StatusBadge>
                                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
                                    <Users size={12} /> {log.targetClass} •{" "}
                                    {log.division === "None" ? "No Div" : `Div ${log.division}`}
                                  </span>
                                </div>
                                <h4 className="font-semibold text-slate-900 dark:text-white text-base truncate">
                                  {log.subject}
                                </h4>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setViewingLog(log)}
                                  className="w-9 h-9 bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center transition-colors"
                                  title="View Full Lesson Plan"
                                  aria-label={`View lesson plan for ${log.subject}`}
                                >
                                  <Eye size={15} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditForm(log)}
                                  className="w-9 h-9 bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center transition-colors"
                                  title="Edit Log"
                                  aria-label={`Edit log for ${log.subject}`}
                                >
                                  <Edit size={15} />
                                </button>
                              </div>
                            </div>

                            <div className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200/80 dark:border-slate-800 mb-2.5">
                              <p className="card-label text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                                <BookMarked size={11} /> Lesson / Chapter
                              </p>
                              <p className="text-sm font-medium text-slate-900 dark:text-white mt-0.5 line-clamp-1">
                                {log.chapterName || log.progress || "—"}
                              </p>
                            </div>

                            {log.contentBreakup && (
                              <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                                <span className="font-semibold text-slate-700 dark:text-slate-200">
                                  Topics:
                                </span>{" "}
                                {log.contentBreakup}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap gap-1.5 border-t border-slate-200/70 dark:border-slate-700/70 pt-3">
                            {log.methodology && (
                              <StatusBadge tone="slate">{log.methodology}</StatusBadge>
                            )}
                            {log.learningAids && (
                              <StatusBadge tone="sky" icon={Check}>
                                Aids Used
                              </StatusBadge>
                            )}
                            {log.homeworkAssigned ? (
                              <StatusBadge tone="amber" icon={Check}>
                                HW Assigned
                              </StatusBadge>
                            ) : (
                              <StatusBadge tone="slate" icon={Minus}>
                                No HW
                              </StatusBadge>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
          </div>
        )}
      </div>

      {/* CREATE / EDIT MODAL */}
      <ModalShell
        open={showForm}
        onClose={closeForm}
        maxWidth="xl"
        title={editingId ? "Edit Lecture Log" : "Log a Lecture"}
        description={
          !editingId && draftSavedAt
            ? "Daily Lesson Plan • Draft saved automatically"
            : "Daily Lesson Plan (Interactive)"
        }
        icon={
          <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <Clock size={18} />
          </div>
        }
        footer={
          <div className="flex justify-end gap-2.5">
            <button type="button" onClick={closeForm} className="btn-secondary h-10 text-xs">
              Cancel
            </button>
            <button
              form="logForm"
              type="submit"
              disabled={submitting}
              className="btn-primary h-10 text-xs"
            >
              {submitting ? "Saving..." : <>Save Lecture Log <CheckCircle2 size={15} /></>}
            </button>
          </div>
        }
      >
        <form id="logForm" onSubmit={handleSubmit} className="space-y-5">
          {/* Row 1: Date & Period */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <label htmlFor="log-date" className="block card-label mb-1.5">
                Date of Lecture
              </label>
              <input
                id="log-date"
                type="date"
                value={formData.logDate}
                onChange={(e) => setFormData({ ...formData, logDate: e.target.value })}
                className="control-input tabular-nums"
                required
              />
            </div>
            <div>
              <label htmlFor="log-period" className="block card-label mb-1.5">
                Period / Slot
              </label>
              <select
                id="log-period"
                value={formData.period}
                onChange={(e) => setFormData({ ...formData, period: e.target.value })}
                className="control-input cursor-pointer"
              >
                {PERIODS.map((p) => (
                  <option key={p} value={p} className="bg-white dark:bg-slate-900">
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Row 2: Target Class, Division & Subject */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="log-class" className="block card-label mb-1.5">
                Target Class
              </label>
              <select
                id="log-class"
                value={formData.targetClass}
                onChange={(e) => handleTargetClassChange(e.target.value)}
                className="control-input cursor-pointer"
              >
                {CLASSES.map((c) => {
                  const isAssigned =
                    (profile?.teachingAssignments || []).some((a) => a.class === c) ||
                    profile?.classAssigned === c;
                  return (
                    <option key={c} value={c} className="bg-white dark:bg-slate-900">
                      {c} {isAssigned ? "★ (My Class)" : ""}
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label htmlFor="log-division" className="block card-label mb-1.5">
                Division
              </label>
              <select
                id="log-division"
                value={formData.division}
                onChange={(e) => setFormData({ ...formData, division: e.target.value })}
                className="control-input cursor-pointer"
              >
                {DIVISIONS.map((d) => (
                  <option key={d} value={d} className="bg-white dark:bg-slate-900">
                    {d === "None" ? "No Division" : `Div ${d}`}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="log-subject" className="block card-label">
                  {isCurrentlyAssignedClass ? "Subject (Assigned)" : "Subject (Proxy)"}
                </label>
                <StatusBadge tone={isCurrentlyAssignedClass ? "emerald" : "amber"}>
                  {isCurrentlyAssignedClass ? "Allocated" : "Proxy / Cover"}
                </StatusBadge>
              </div>
              <select
                id="log-subject"
                value={formData.subject}
                onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                className="control-input cursor-pointer"
                required
              >
                {currentAvailableSubjects.map((s) => (
                  <option key={s} value={s} className="bg-white dark:bg-slate-900">
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!isCurrentlyAssignedClass && (
            <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-xl p-3 flex items-center gap-2.5 text-amber-800 dark:text-amber-200 text-xs font-medium">
              <AlertCircle size={15} className="text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                Logging as a <strong>Proxy / Extra Lecture</strong> for {formData.targetClass}. Full subject list enabled.
              </span>
            </div>
          )}

          {/* Row 3: Lesson / Chapter */}
          <div>
            <label htmlFor="log-chapter" className="block card-label mb-1.5">
              Name of Lesson / Poem / Chapter
            </label>
            <input
              id="log-chapter"
              type="text"
              placeholder="e.g. Chapter 3 - Chemical Reactions and Equations"
              value={formData.chapterName}
              onChange={(e) => setFormData({ ...formData, chapterName: e.target.value })}
              className="control-input"
              required
            />
          </div>

          {/* Row 4 & 5 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="log-breakup" className="block card-label mb-1.5">
                Content Breakup (Key Sub-Topics)
              </label>
              <textarea
                id="log-breakup"
                placeholder="Outline concepts, theorems, problems covered..."
                value={formData.contentBreakup}
                onChange={(e) => setFormData({ ...formData, contentBreakup: e.target.value })}
                className="control-input h-24 py-2.5 resize-none"
              />
            </div>

            <div>
              <label htmlFor="log-activity" className="block card-label mb-1.5">
                Classroom Activity
              </label>
              <textarea
                id="log-activity"
                placeholder="e.g. Demonstration, group discussion..."
                value={formData.activity}
                onChange={(e) => setFormData({ ...formData, activity: e.target.value })}
                className="control-input h-24 py-2.5 resize-none"
              />
            </div>
          </div>

          {/* Row 6: Methodology */}
          <div>
            <p className="card-label mb-2">Teaching Methodology / Strategy</p>
            <div className="flex flex-wrap gap-1.5">
              {METHODOLOGIES.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setFormData({ ...formData, methodology: m })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    formData.methodology === m
                      ? "bg-indigo-600 border-indigo-600 text-white"
                      : "bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-indigo-300"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {/* Row 7: Learning Aids */}
          <div>
            <label htmlFor="log-aids" className="block card-label mb-1.5">
              Learning Aids / Props Used
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {COMMON_AIDS.map((aid) => (
                <button
                  key={aid}
                  type="button"
                  onClick={() => appendAid(aid)}
                  className="px-2.5 py-1 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 rounded-md text-[11px] font-medium border border-indigo-200/70 dark:border-indigo-800/60 transition-colors"
                >
                  + {aid}
                </button>
              ))}
            </div>
            <input
              id="log-aids"
              type="text"
              placeholder="e.g. Textbook, Smartboard, Flashcards"
              value={formData.learningAids}
              onChange={(e) => setFormData({ ...formData, learningAids: e.target.value })}
              className="control-input"
            />
          </div>

          {/* Row 8: Values Extracted & Content Outcomes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="log-values" className="block card-label mb-1.5">
                Values Extracted
              </label>
              <input
                id="log-values"
                type="text"
                placeholder="e.g. Scientific Curiosity, Accuracy, Patience"
                value={formData.valuesExtracted}
                onChange={(e) => setFormData({ ...formData, valuesExtracted: e.target.value })}
                className="control-input"
              />
            </div>
            <div>
              <label htmlFor="log-outcomes" className="block card-label mb-1.5">
                Learning Outcomes
              </label>
              <input
                id="log-outcomes"
                type="text"
                placeholder="e.g. Students successfully balanced equations"
                value={formData.contentOutcomes}
                onChange={(e) => setFormData({ ...formData, contentOutcomes: e.target.value })}
                className="control-input"
              />
            </div>
          </div>

          {/* Row 9: Evaluation & Homework */}
          <div className="surface-subtle rounded-xl p-4 space-y-4">
            <div>
              <label htmlFor="log-eval" className="block card-label mb-1.5">
                Evaluation / Assessment
              </label>
              <input
                id="log-eval"
                type="text"
                placeholder="e.g. Spot quiz, individual textbook checking"
                value={formData.evaluation}
                onChange={(e) => setFormData({ ...formData, evaluation: e.target.value })}
                className="control-input"
              />
            </div>

            <div className="flex items-center justify-between gap-4 pt-1">
              <div>
                <h4 className="font-semibold text-slate-900 dark:text-white text-sm">
                  Homework Given?
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Record tasks assigned to students.
                </p>
              </div>
              <div className="flex bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700 p-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, homeworkAssigned: true })}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                    formData.homeworkAssigned
                      ? "bg-indigo-600 text-white"
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setFormData({ ...formData, homeworkAssigned: false, assignment: "" })
                  }
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                    !formData.homeworkAssigned
                      ? "bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-100"
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  No
                </button>
              </div>
            </div>

            {formData.homeworkAssigned && (
              <div className="animate-in fade-in">
                <input
                  type="text"
                  placeholder="e.g. Solve questions 1 through 5 on Page 42"
                  value={formData.assignment}
                  onChange={(e) => setFormData({ ...formData, assignment: e.target.value })}
                  className="control-input"
                  required
                />
              </div>
            )}
          </div>
        </form>
      </ModalShell>

      {/* FULL LESSON PLAN PREVIEW MODAL */}
      <ModalShell
        open={Boolean(viewingLog)}
        onClose={() => setViewingLog(null)}
        maxWidth="lg"
        title={viewingLog?.subject || "Lesson Plan"}
        description={
          viewingLog
            ? `${viewingLog.period} • ${viewingLog.targetClass} (${
                viewingLog.division === "None" ? "No Div" : `Div ${viewingLog.division}`
              }) • ${formatDate(viewingLog.logDate || viewingLog.dateStr)}`
            : ""
        }
        footer={
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setViewingLog(null)}
              className="btn-secondary h-9 text-xs"
            >
              Close View
            </button>
          </div>
        }
      >
        {viewingLog && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <DetailRow
              label="Lesson / Chapter"
              value={viewingLog.chapterName || viewingLog.progress}
              bold
              fullWidth
            />
            <DetailRow label="Content Breakup" value={viewingLog.contentBreakup || "—"} fullWidth />
            <DetailRow label="Classroom Activity" value={viewingLog.activity || "—"} fullWidth />
            <DetailRow label="Methodology" value={viewingLog.methodology || "—"} />
            <DetailRow label="Learning Aids" value={viewingLog.learningAids || "—"} />
            <DetailRow label="Values Extracted" value={viewingLog.valuesExtracted || "—"} />
            <DetailRow label="Learning Outcomes" value={viewingLog.contentOutcomes || "—"} />
            <DetailRow label="Evaluation" value={viewingLog.evaluation || "—"} />
            <DetailRow
              label="Assignment / Homework"
              value={
                viewingLog.homeworkAssigned ? viewingLog.assignment || "Assigned" : "No Homework"
              }
            />
          </div>
        )}
      </ModalShell>
    </div>
  );
}

function DetailRow({ label, value, bold = false, fullWidth = false }) {
  return (
    <div className={`surface-subtle rounded-lg p-3.5 ${fullWidth ? "sm:col-span-2" : ""}`}>
      <p className="card-label">{label}</p>
      <p
        className={`mt-1 leading-relaxed ${
          bold
            ? "font-semibold text-base text-indigo-700 dark:text-indigo-300"
            : "font-medium text-slate-800 dark:text-slate-100 text-sm"
        }`}
      >
        {value}
      </p>
    </div>
  );
}
