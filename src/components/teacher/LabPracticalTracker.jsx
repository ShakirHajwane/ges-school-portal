import React, { useState, useEffect } from "react";
import { collection, query, where, getDocs, doc, setDoc, onSnapshot } from "firebase/firestore";
import {
  Terminal,
  CheckCircle2,
  Clock,
  Users,
  Search,
  RotateCcw,
  CheckSquare,
  Square,
  Filter,
  AlertTriangle,
  Percent,
  X,
} from "lucide-react";
import { db, CLASSES } from "../../firebase";
import { useNotifications } from "../../contexts/NotificationContext";
import { useClassMeta, rollNumbersFor } from "../../lib/useClassMeta";
import {
  PageHeader,
  StatCard,
  StatusBadge,
  EmptyState,
  SkeletonCard,
  ModalShell,
} from "../ui";

export default function LabPracticalTracker({ profile }) {
  const { pushToast } = useNotifications();

  // Find classes where this teacher teaches I.T. or Computer Science
  const assignedITClasses = Array.isArray(profile?.teachingAssignments)
    ? profile.teachingAssignments
        .filter(
          (a) =>
            a.subject?.toLowerCase().includes("i.t.") ||
            a.subject?.toLowerCase().includes("computer") ||
            a.subject?.toLowerCase().includes("information technology")
        )
        .map((a) => a.class)
    : [];

  const defaultClass =
    assignedITClasses.length > 0
      ? assignedITClasses[0]
      : profile.classAssigned && profile.classAssigned !== "None"
      ? profile.classAssigned
      : "Class 9";

  // Persistent Selected Class across browser tab switches
  const [selectedClass, setSelectedClass] = useState(() => {
    return localStorage.getItem("ges_lab_selected_class") || defaultClass;
  });

  const [searchQuery, setSearchQuery] = useState("");
  const [students, setStudents] = useState([]);
  const [completedRolls, setCompletedRolls] = useState(() => {
    const cleanClass = (localStorage.getItem("ges_lab_selected_class") || defaultClass).replace(/\s+/g, "");
    const cached = localStorage.getItem(`ges_lab_tally_${cleanClass}`);
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return new Set(parsed);
      } catch (e) {}
    }
    return new Set();
  });
  const [loadingRoster, setLoadingRoster] = useState(true);

  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  const meta = useClassMeta(selectedClass);
  const rollNumbers = rollNumbersFor(meta.strength || 50);

  useEffect(() => {
    if (selectedClass) {
      localStorage.setItem("ges_lab_selected_class", selectedClass);
    }
  }, [selectedClass]);

  // 1. Fetch student profiles to get names & roll numbers
  useEffect(() => {
    const fetchClassStudents = async () => {
      setLoadingRoster(true);
      try {
        const q = query(collection(db, "student_profiles"), where("classAssigned", "==", selectedClass));
        const snap = await getDocs(q);
        const map = {};
        snap.docs.forEach((d) => {
          const data = d.data();
          if (data.rollNo) {
            map[Number(data.rollNo)] = data.name || `Student ${data.rollNo}`;
          }
        });

        const rosterList = rollNumbers.map((roll) => ({
          rollNo: roll,
          name: map[roll] || `Student Roll ${roll}`,
        }));

        setStudents(rosterList);
      } catch (err) {
        console.error("Error loading lab roster:", err);
        pushToast("Error", "Could not load student roster for lab tracker.", "error");
      } finally {
        setLoadingRoster(false);
      }
    };

    fetchClassStudents();
  }, [selectedClass, meta.strength]);

  // 2. Dual-Sync (LocalStorage + Firestore) for Completed Practicals
  useEffect(() => {
    const cleanClass = selectedClass.replace(/\s+/g, "");
    const storageKey = `ges_lab_tally_${cleanClass}`;

    const localCached = localStorage.getItem(storageKey);
    if (localCached) {
      try {
        const parsed = JSON.parse(localCached);
        if (Array.isArray(parsed)) {
          setCompletedRolls(new Set(parsed));
        }
      } catch (e) {}
    }

    const docId = `${cleanClass}_IT_active_tally`;
    const docRef = doc(db, "practical_sessions", docId);

    const unsub = onSnapshot(
      docRef,
      async (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          const rollsArray = Array.isArray(data.completedRolls) ? data.completedRolls : [];
          setCompletedRolls(new Set(rollsArray));
          localStorage.setItem(storageKey, JSON.stringify(rollsArray));
        } else {
          const currentSaved = localStorage.getItem(storageKey);
          if (currentSaved) {
            try {
              const parsed = JSON.parse(currentSaved);
              if (Array.isArray(parsed) && parsed.length > 0) {
                await setDoc(
                  docRef,
                  {
                    class: selectedClass,
                    subject: "I.T.",
                    completedRolls: parsed,
                    updatedBy: profile?.name || "Teacher",
                    updatedAt: new Date().toISOString(),
                  },
                  { merge: true }
                );
              }
            } catch (e) {}
          }
        }
      },
      (err) => {
        console.warn("Practical session cloud sync warning:", err);
      }
    );

    return () => unsub();
  }, [selectedClass, profile?.name]);

  const toggleStudentComplete = async (rollNo) => {
    const cleanClass = selectedClass.replace(/\s+/g, "");
    const storageKey = `ges_lab_tally_${cleanClass}`;

    const nextSet = new Set(completedRolls);
    if (nextSet.has(rollNo)) {
      nextSet.delete(rollNo);
    } else {
      nextSet.add(rollNo);
    }

    const rollsArray = Array.from(nextSet);

    setCompletedRolls(nextSet);
    localStorage.setItem(storageKey, JSON.stringify(rollsArray));

    try {
      const docId = `${cleanClass}_IT_active_tally`;
      const docRef = doc(db, "practical_sessions", docId);

      await setDoc(
        docRef,
        {
          class: selectedClass,
          subject: "I.T.",
          completedRolls: rollsArray,
          updatedBy: profile?.name || "Teacher",
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    } catch (err) {
      console.error("Failed to sync practical status to cloud:", err);
    }
  };

  const executeResetSession = async () => {
    setIsResetting(true);
    const cleanClass = selectedClass.replace(/\s+/g, "");
    const storageKey = `ges_lab_tally_${cleanClass}`;

    setCompletedRolls(new Set());
    localStorage.removeItem(storageKey);

    try {
      const docId = `${cleanClass}_IT_active_tally`;
      const docRef = doc(db, "practical_sessions", docId);

      await setDoc(
        docRef,
        {
          class: selectedClass,
          subject: "I.T.",
          completedRolls: [],
          updatedBy: profile?.name || "Teacher",
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );

      pushToast("Session Cleared", `Practical records reset for ${selectedClass}.`, "info");
      setShowResetConfirm(false);
    } catch (err) {
      pushToast("Error", "Could not reset cloud records.", "error");
    } finally {
      setIsResetting(false);
    }
  };

  const filteredStudents = students.filter((s) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return s.name.toLowerCase().includes(q) || String(s.rollNo).includes(q);
  });

  const totalCount = students.length;
  const completedCount = completedRolls.size;
  const pendingCount = Math.max(0, totalCount - completedCount);
  const progressPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return (
    <div className="space-y-6 animate-in fade-in pb-16">
      <PageHeader
        title="Rolling Practical Tally Tracker"
        subtitle="Tap a student as soon as they finish their lab exercise. Check-offs persist across sessions until manually reset."
        badge={
          <StatusBadge tone="sky" icon={Terminal} dot>
            I.T. Computer Lab
          </StatusBadge>
        }
        actions={
          <button
            type="button"
            onClick={() => setShowResetConfirm(true)}
            className="btn-secondary h-10 text-xs text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-900/60"
            title="Reset practical tally for this class"
          >
            <RotateCcw size={15} /> Reset Class Tally
          </button>
        }
      />

      {/* KPI STRIP */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Evaluated / Done"
          value={`${completedCount} / ${totalCount}`}
          loading={loadingRoster}
          icon={CheckCircle2}
          tone="emerald"
          meta={`${selectedClass} completed`}
        />
        <StatCard
          label="Remaining Queue"
          value={pendingCount}
          loading={loadingRoster}
          icon={Clock}
          tone="amber"
          meta="Awaiting check-off"
        />
        <StatCard
          label="Completion Rate"
          value={`${progressPercent}%`}
          loading={loadingRoster}
          icon={Percent}
          tone="indigo"
          meta="Synced to cloud"
        />
      </div>

      {/* FILTER BAR & PROGRESS */}
      <div className="surface-card p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="lab-class-select" className="flex items-center gap-1.5 card-label mb-1.5">
              <Filter size={12} /> Target Practical Class
            </label>
            <select
              id="lab-class-select"
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="control-input cursor-pointer"
            >
              {CLASSES.map((c) => (
                <option key={c} value={c} className="bg-white dark:bg-slate-900">
                  {c} {assignedITClasses.includes(c) ? "★ (My I.T. Class)" : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="lab-search-input" className="flex items-center gap-1.5 card-label mb-1.5">
              <Search size={12} /> Search Student
            </label>
            <div className="relative">
              <input
                id="lab-search-input"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Name or roll number..."
                className="control-input pr-9"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  aria-label="Clear search"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Progress Track */}
        <div className="pt-2 space-y-1.5">
          <div className="flex justify-between items-center text-xs font-medium">
            <span className="text-slate-600 dark:text-slate-300">
              Period Progress ({selectedClass})
            </span>
            <span className="text-indigo-600 dark:text-indigo-400 font-semibold tabular-nums">
              {progressPercent}% Evaluated
            </span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="w-full bg-slate-100 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden"
          >
            <div
              className="bg-indigo-600 dark:bg-indigo-500 h-full transition-all duration-300 rounded-full"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* ROSTER CHECKLIST */}
      <div className="surface-card p-5 md:p-6">
        {loadingRoster ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {Array.from({ length: 8 }).map((_, i) => (
              <SkeletonCard key={i} lines={1} hasIcon={false} />
            ))}
          </div>
        ) : filteredStudents.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No students found"
            description="No students matched your search filter."
            action={
              searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="btn-secondary h-9 text-xs"
                >
                  Clear Filter
                </button>
              ) : null
            }
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {filteredStudents.map((s) => {
              const isDone = completedRolls.has(s.rollNo);

              return (
                <button
                  key={s.rollNo}
                  type="button"
                  onClick={() => toggleStudentComplete(s.rollNo)}
                  aria-pressed={isDone}
                  className={`p-3.5 rounded-xl border text-left transition-colors flex items-center justify-between gap-3 min-h-[68px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 group ${
                    isDone
                      ? "bg-emerald-50/90 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800/80"
                      : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-600"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <span className="inline-block px-2 py-0.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold text-[11px] rounded-md mb-1 tabular-nums">
                      Roll {s.rollNo}
                    </span>
                    <h4
                      className={`font-semibold text-sm truncate ${
                        isDone
                          ? "text-emerald-900 dark:text-emerald-200 line-through opacity-85"
                          : "text-slate-900 dark:text-white"
                      }`}
                    >
                      {s.name}
                    </h4>
                  </div>

                  <span className="shrink-0">
                    {isDone ? (
                      <CheckSquare className="text-emerald-600 dark:text-emerald-400" size={20} />
                    ) : (
                      <Square className="text-slate-300 dark:text-slate-600 group-hover:text-indigo-500" size={20} />
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* IN-APP RESET CONFIRMATION MODAL */}
      <ModalShell
        open={showResetConfirm}
        onClose={() => !isResetting && setShowResetConfirm(false)}
        maxWidth="sm"
        title="Reset Practical Tally?"
        description={`Clear all completed practical check-offs for ${selectedClass}`}
        icon={
          <div className="w-9 h-9 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <AlertTriangle size={18} />
          </div>
        }
        footer={
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setShowResetConfirm(false)}
              disabled={isResetting}
              className="btn-secondary h-10 text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={executeResetSession}
              disabled={isResetting}
              className="h-10 px-4 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              {isResetting ? (
                "Resetting..."
              ) : (
                <>
                  <RotateCcw size={14} /> Yes, Clear All
                </>
              )}
            </button>
          </div>
        }
      >
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          Are you sure you want to clear all practical check-offs for{" "}
          <strong className="text-slate-900 dark:text-white">{selectedClass}</strong>? This clears
          checked students in both local storage and cloud records and cannot be undone.
        </p>
      </ModalShell>
    </div>
  );
}
