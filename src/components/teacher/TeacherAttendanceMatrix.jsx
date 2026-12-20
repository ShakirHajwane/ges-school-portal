// C:\SchoolKEM\src\components\teacher\TeacherAttendanceMatrix.jsx
import React, { useState, useEffect, useMemo, useId } from "react";
import { collection, addDoc, serverTimestamp, query, where, onSnapshot, getDocs } from "firebase/firestore";
import {
  CheckCircle2, AlertOctagon, Edit, Users, Filter,
  ArrowRightLeft, Search, ChevronDown, UserCheck, UserX, Clock, Loader2
} from "lucide-react";
import { db, CLASSES } from "../../firebase";
import { useClassMeta, rollNumbersFor } from "../../lib/useClassMeta";
import { useNotifications } from "../../contexts/NotificationContext";
import { getLocalDateStr } from "../../lib/proxyEngine";
import { PageHeader, StatCard, StatusBadge, SkeletonTable, EmptyState } from "../ui";

export default function TeacherAttendanceMatrix({ profile, setTab }) {
  const defaultClass = (profile.classAssigned && profile.classAssigned !== "None")
    ? profile.classAssigned
    : "Class 1";

  const [selectedClass, setSelectedClass] = useState(defaultClass);
  const [myProxyClassesToday, setMyProxyClassesToday] = useState([]);
  const isProxy = profile.role !== "admin" && selectedClass !== profile.classAssigned;

  const meta = useClassMeta(selectedClass);
  const rollNumbers = rollNumbersFor(meta.strength);

  const [presentMap, setPresentMap] = useState({});
  const [lateMap, setLateMap] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [alreadySubmitted, setAlreadySubmitted] = useState(false);
  const [checking, setChecking] = useState(true);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  // Student UIDs and optional display names mapped by Roll Numbers
  const [studentMap, setStudentMap] = useState({});
  const [studentNames, setStudentNames] = useState({});

  const { pushToast } = useNotifications();
  const baseId = useId();

  // Listen to today's proxy assignments for this teacher so they can switch to their proxy class in 1 click
  useEffect(() => {
    const today = getLocalDateStr();
    const qProx = query(
      collection(db, "proxy_assignments"),
      where("dateStr", "==", today),
      where("proxyTeacherUid", "==", profile.uid)
    );
    const unsub = onSnapshot(qProx, (snap) => {
      const assigned = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((p) => p.status === "Assigned");
      setMyProxyClassesToday(assigned);

      if ((!profile.classAssigned || profile.classAssigned === "None") && assigned.length > 0) {
        setSelectedClass(assigned[0].className);
      }
    });
    return () => unsub();
  }, [profile.uid, profile.classAssigned]);

  useEffect(() => {
    setChecking(true);
    setPresentMap({});
    setLateMap({});
    setSearchQuery("");
    setStatusFilter("all");

    const fetchStudents = async () => {
      try {
        const sq = query(collection(db, "student_profiles"), where("classAssigned", "==", selectedClass));
        const snap = await getDocs(sq);
        const uidMap = {};
        const nameMap = {};
        snap.forEach((d) => {
          const data = d.data();
          if (data.rollNo) {
            uidMap[data.rollNo] = d.id;
            if (data.name) nameMap[data.rollNo] = data.name;
          }
        });
        setStudentMap(uidMap);
        setStudentNames(nameMap);
      } catch (err) {
        console.error("Error fetching class roster:", err);
      }
    };
    fetchStudents();

    const today = getLocalDateStr();
    const q = query(collection(db, "attendance_logs"), where("class", "==", selectedClass));

    const unsub = onSnapshot(q, (snap) => {
      let found = false;
      snap.forEach((d) => {
        const logDate = d.data().date || "";
        const logDateStr = d.data().dateStr || "";
        if (logDate.includes(today) || logDateStr === today) found = true;
      });
      setAlreadySubmitted(found);
      setChecking(false);
    });

    return unsub;
  }, [selectedClass]);

  const setStudentStatus = (roll, status) => {
    if (status === "P") {
      setPresentMap((prev) => ({ ...prev, [roll]: true }));
      setLateMap((prev) => {
        const next = { ...prev };
        delete next[roll];
        return next;
      });
    } else if (status === "L") {
      setPresentMap((prev) => ({ ...prev, [roll]: true }));
      setLateMap((prev) => ({ ...prev, [roll]: true }));
    } else {
      setPresentMap((prev) => ({ ...prev, [roll]: false }));
      setLateMap((prev) => {
        const next = { ...prev };
        delete next[roll];
        return next;
      });
    }
  };

  const getStudentStatus = (roll) => {
    if (presentMap[roll] === true) {
      return lateMap[roll] ? "L" : "P";
    }
    if (presentMap[roll] === false) return "A";
    return null;
  };

  const submitAttendance = async () => {
    if (Object.keys(presentMap).length === 0) {
      pushToast("Empty record", "Mark at least one student present before submitting.", "error");
      return;
    }

    setIsSubmitting(true);
    try {
      const presentArray = Object.keys(presentMap).filter((k) => presentMap[k]).map(Number);
      const today = getLocalDateStr();

      // 1. Submit the attendance record with clientNotified: true to prevent duplicate Cloud Function notices
      await addDoc(collection(db, "attendance_logs"), {
        teacher_name: isProxy ? `${profile.name} (Proxy)` : profile.name,
        teacherUid: profile.uid,
        markedByUid: profile.uid,
        markedByName: profile.name,
        isProxy: isProxy,
        class: selectedClass,
        date: new Date().toISOString(),
        dateStr: today,
        present_students: presentArray,
        clientNotified: true,
        timestamp: serverTimestamp(),
        status: isProxy ? "Proxy Record" : "Original Record",
      });

      // 2. Broadcast individual notices to every student in this class
      const noticePromises = rollNumbers.map((roll) => {
        const uid = studentMap[roll];
        if (!uid) return null;
        const isPresent = presentArray.includes(roll);
        return addDoc(collection(db, "notices"), {
          recipientId: uid,
          recipientClass: selectedClass,
          title: isPresent ? "Attendance Marked" : "Absent Today",
          message: isPresent
            ? `You were marked present on ${new Date().toLocaleDateString("en-GB")}.`
            : `You were marked absent on ${new Date().toLocaleDateString("en-GB")}.`,
          type: isPresent ? "attendance_present" : "attendance_absent",
          timestamp: serverTimestamp(),
          read: false
        });
      }).filter(Boolean);

      await Promise.all(noticePromises);

      pushToast(
        "Database synced",
        isProxy ? `Proxy attendance for ${selectedClass} saved successfully.` : "Attendance saved.",
        "success"
      );
      setPresentMap({});
      setLateMap({});
    } catch (error) {
      console.error(error);
      pushToast("Error", error.message || "Failed to submit attendance.", "error");
    }
    setIsSubmitting(false);
  };

  const markAll = (value) => {
    const next = {};
    rollNumbers.forEach((n) => (next[n] = value));
    setPresentMap(next);
    setLateMap({});
  };

  // Summary KPIs
  const summary = useMemo(() => {
    const total = rollNumbers.length;
    let present = 0;
    let late = 0;
    let absent = 0;

    rollNumbers.forEach((roll) => {
      if (presentMap[roll] === true) {
        if (lateMap[roll]) late++;
        else present++;
      } else if (presentMap[roll] === false) {
        absent++;
      }
    });

    const totalAttending = present + late;
    const pct = total > 0 ? Math.round((totalAttending / total) * 100) : 0;
    return { total, present: totalAttending, late, absent, pct };
  }, [rollNumbers, presentMap, lateMap]);

  // Filtered rows
  const filteredRolls = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rollNumbers.filter((roll) => {
      const name = (studentNames[roll] || "").toLowerCase();
      const matchesQuery = !q || String(roll).includes(q) || name.includes(q);
      if (!matchesQuery) return false;

      const st = getStudentStatus(roll);
      if (statusFilter === "present") return st === "P" || st === "L";
      if (statusFilter === "absent") return st === "A";
      if (statusFilter === "late") return st === "L";
      if (statusFilter === "unmarked") return st === null;
      return true;
    });
  }, [rollNumbers, studentNames, searchQuery, statusFilter, presentMap, lateMap]);

  return (
    <div className="space-y-6 animate-in fade-in pb-12">
      <PageHeader
        title={`Attendance: ${selectedClass}`}
        subtitle={`${rollNumbers.length} enrolled students • Daily attendance roster`}
        badge={
          isProxy ? (
            <StatusBadge tone="amber" dot>
              Proxy Mode
            </StatusBadge>
          ) : null
        }
        actions={
          !checking && !alreadySubmitted ? (
            <button
              type="button"
              onClick={submitAttendance}
              disabled={isSubmitting}
              className="btn-primary h-10 px-5"
            >
              {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
              {isSubmitting ? "Submitting..." : isProxy ? "Submit as Proxy" : "Submit Attendance"}
            </button>
          ) : null
        }
      />

      {/* 1. CLASS SELECTOR BAR */}
      <div className="surface-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 ring-1 ring-inset ring-indigo-600/15 dark:ring-indigo-400/20 flex items-center justify-center shrink-0">
            <Users size={17} />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Roster Target</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Select a class or switch to a proxy duty assigned today
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {myProxyClassesToday.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setSelectedClass(p.className)}
              className={`h-9 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border transition-colors ${
                selectedClass === p.className
                  ? "bg-amber-500 text-slate-950 border-amber-500"
                  : "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-950/70"
              }`}
            >
              <ArrowRightLeft size={13} />
              My Proxy: {p.className} (P{p.periodNumber})
            </button>
          ))}

          <div className="flex items-center gap-2">
            <label htmlFor={`${baseId}-class`} className="text-xs font-medium text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 whitespace-nowrap">
              <Filter size={13} /> Class:
            </label>
            <div className="relative w-52">
              <select
                id={`${baseId}-class`}
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                className="control-input h-9 pr-8 appearance-none cursor-pointer text-xs"
              >
                {CLASSES.map((c) => {
                  const isMyProxy = myProxyClassesToday.some((p) => p.className === c);
                  return (
                    <option key={c} value={c}>
                      {c} {c === profile.classAssigned ? "(Homeroom)" : isMyProxy ? "(Proxy Today)" : ""}
                    </option>
                  );
                })}
              </select>
              <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            </div>
          </div>
        </div>
      </div>

      {/* 2. PROXY MODE BANNER */}
      {isProxy && (
        <div className="bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/70 rounded-xl p-4 flex items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <AlertOctagon size={18} />
            </div>
            <div>
              <h4 className="text-sm font-semibold text-amber-950 dark:text-amber-200">Proxy / Substitute Mode Active</h4>
              <p className="text-xs text-amber-800/90 dark:text-amber-300/90 mt-0.5 leading-relaxed">
                This session will be logged under <strong>{profile.name} (Proxy)</strong> and synced to both your records and the homeroom teacher&apos;s records.
              </p>
            </div>
          </div>
          <StatusBadge tone="amber" className="hidden sm:inline-flex shrink-0">
            Substitute Entry
          </StatusBadge>
        </div>
      )}

      {/* 3. CONTENT AREA */}
      {checking ? (
        <SkeletonTable rows={8} cols={3} />
      ) : alreadySubmitted ? (
        <div className="surface-card p-8 sm:p-10 text-center flex flex-col items-center">
          <div className="w-14 h-14 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 ring-1 ring-inset ring-emerald-600/20 dark:ring-emerald-400/20 flex items-center justify-center mb-4">
            <CheckCircle2 size={28} />
          </div>
          <h3 className="text-xl font-semibold text-slate-900 dark:text-slate-100 font-display">
            Attendance Already Submitted
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mt-1.5">
            Today&apos;s master attendance log for <strong>{selectedClass}</strong> has already been recorded.
          </p>
          <div className="mt-6 surface-subtle p-5 max-w-sm w-full flex flex-col items-center gap-3">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Need to update a late student or correct an entry?
            </p>
            <button
              type="button"
              onClick={() => setTab("records")}
              className="btn-primary h-9 px-4 text-xs"
            >
              <Edit size={14} /> Open Editor in Records
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard label="Total Roster" value={summary.total} icon={Users} tone="navy" />
            <StatCard
              label="Present (incl. Late)"
              value={summary.present}
              icon={UserCheck}
              tone="emerald"
              meta={summary.late > 0 ? `${summary.late} marked late` : "On-time & present"}
            />
            <StatCard label="Marked Absent" value={summary.absent} icon={UserX} tone="rose" />
            <StatCard
              label="Session Rate"
              value={`${summary.pct}%`}
              icon={Clock}
              tone={summary.pct >= 75 ? "emerald" : summary.present > 0 ? "amber" : "slate"}
              meta="Live calculation"
            />
          </div>

          {/* Search, Filter & Quick Bulk Actions */}
          <div className="surface-card overflow-hidden">
            <div className="p-4 border-b border-slate-200/80 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <div className="relative flex-1 min-w-[200px] max-w-xs">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  <input
                    type="search"
                    aria-label="Search student by roll or name"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search roll no. or student name..."
                    className="control-input h-9 pl-9 text-xs"
                  />
                </div>

                <div className="inline-flex bg-slate-100 dark:bg-slate-950 p-0.5 rounded-lg border border-slate-200/80 dark:border-slate-800">
                  {[
                    { id: "all", label: "All" },
                    { id: "present", label: "Present" },
                    { id: "absent", label: "Absent" },
                    { id: "late", label: "Late" },
                    { id: "unmarked", label: "Unmarked" },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setStatusFilter(f.id)}
                      className={`h-8 px-2.5 rounded-md text-xs font-medium transition-colors ${
                        statusFilter === f.id
                          ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs"
                          : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => markAll(true)}
                  className="h-9 px-3 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30 font-medium text-xs transition-colors"
                >
                  Mark All Present
                </button>
                <button
                  type="button"
                  onClick={() => markAll(false)}
                  className="h-9 px-3 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/15 dark:hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-500/30 font-medium text-xs transition-colors"
                >
                  Mark All Absent
                </button>
              </div>
            </div>

            {/* Sticky Attendance Matrix Table */}
            {filteredRolls.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  compact
                  icon={Search}
                  title="No matching students"
                  description="Clear your search query or status filter to view the full class roster."
                />
              </div>
            ) : (
              <div className="overflow-auto max-h-[60vh] scroll-thin" tabIndex={0} role="region" aria-label="Student attendance matrix">
                <table className="w-full text-left border-separate border-spacing-0">
                  <thead className="sticky top-0 z-20">
                    <tr className="bg-[#0f2b46] dark:bg-[#081728] text-[11px] font-semibold uppercase tracking-wider text-slate-100">
                      <th className="sticky left-0 z-30 bg-[#0f2b46] dark:bg-[#081728] px-4 py-3 border-b border-r border-[#1f4268] dark:border-slate-700/80 min-w-[180px]">
                        Student / Roll No.
                      </th>
                      <th className="px-4 py-3 border-b border-r border-[#1f4268] dark:border-slate-700/80">
                        Current Status
                      </th>
                      <th className="px-4 py-3 border-b border-[#1f4268] dark:border-slate-700/80 text-right">
                        One-Tap Mark (P / A / L)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="text-sm">
                    {filteredRolls.map((num) => {
                      const st = getStudentStatus(num);
                      const studentName = studentNames[num];
                      return (
                        <tr
                          key={num}
                          className="group hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <th
                            scope="row"
                            className="sticky left-0 z-10 bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800/60 px-4 py-3 border-b border-r border-slate-100 dark:border-slate-800/80 font-normal"
                          >
                            <div className="flex items-center gap-3">
                              <span className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold tabular-nums flex items-center justify-center shrink-0">
                                {num}
                              </span>
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                                  {studentName || `Roll No. ${num}`}
                                </p>
                                {studentName && (
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                    Roll #{num}
                                  </p>
                                )}
                              </div>
                            </div>
                          </th>

                          <td className="px-4 py-3 border-b border-slate-100 dark:border-slate-800/80 whitespace-nowrap">
                            {st === "P" && <StatusBadge tone="emerald" dot>Present</StatusBadge>}
                            {st === "L" && <StatusBadge tone="amber" dot>Late (Present)</StatusBadge>}
                            {st === "A" && <StatusBadge tone="rose" dot>Absent</StatusBadge>}
                            {st === null && <StatusBadge tone="slate">Unmarked</StatusBadge>}
                          </td>

                          <td className="px-4 py-3 border-b border-slate-100 dark:border-slate-800/80 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5" role="group" aria-label={`Mark roll ${num}`}>
                              <button
                                type="button"
                                onClick={() => setStudentStatus(num, "P")}
                                aria-pressed={st === "P"}
                                className={`h-9 w-9 rounded-lg text-xs font-semibold border transition-colors ${
                                  st === "P"
                                    ? "bg-emerald-600 border-emerald-600 text-white shadow-2xs"
                                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300"
                                }`}
                              >
                                P
                              </button>
                              <button
                                type="button"
                                onClick={() => setStudentStatus(num, "A")}
                                aria-pressed={st === "A"}
                                className={`h-9 w-9 rounded-lg text-xs font-semibold border transition-colors ${
                                  st === "A"
                                    ? "bg-rose-600 border-rose-600 text-white shadow-2xs"
                                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-rose-400 hover:text-rose-700 dark:hover:text-rose-300"
                                }`}
                              >
                                A
                              </button>
                              <button
                                type="button"
                                onClick={() => setStudentStatus(num, "L")}
                                aria-pressed={st === "L"}
                                className={`h-9 w-9 rounded-lg text-xs font-semibold border transition-colors ${
                                  st === "L"
                                    ? "bg-amber-500 border-amber-500 text-slate-950 shadow-2xs"
                                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-amber-400 hover:text-amber-700 dark:hover:text-amber-300"
                                }`}
                              >
                                L
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Sticky Bottom Submit Footer */}
            <div className="px-4 py-3 bg-slate-50 dark:bg-slate-950/70 border-t border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Showing {filteredRolls.length} of {rollNumbers.length} students &bull; {summary.present} Present / {summary.absent} Absent
              </p>
              <button
                type="button"
                onClick={submitAttendance}
                disabled={isSubmitting}
                className="btn-primary h-9 px-4 text-xs"
              >
                {isSubmitting ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                {isSubmitting ? "Submitting..." : isProxy ? "Submit as Proxy" : "Submit Attendance"}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
