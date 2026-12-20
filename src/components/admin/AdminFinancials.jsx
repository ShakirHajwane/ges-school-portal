import React, { useState, useEffect, useId } from "react";
import { collection, query, where, getDocs, getDoc, addDoc, serverTimestamp, setDoc, doc } from "firebase/firestore";
import {
  Search, Filter, BellRing, CheckCircle2, AlertTriangle, Users,
  Settings, Save, ChevronDown, Loader2
} from "lucide-react";
import { db, CLASSES } from "../../firebase";
import { useNotifications } from "../../contexts/NotificationContext";
import { PageHeader, StatCard, StatusBadge, EmptyState, SkeletonCard } from "../ui";
import { ConfirmDialog } from "../shared/UIBits";

export default function AdminFinancials() {
  const { pushToast } = useNotifications();
  const baseId = useId();

  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [classFilter, setClassFilter] = useState("All");

  const [isAlerting, setIsAlerting] = useState(false);
  const [confirmAlertOpen, setConfirmAlertOpen] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  // Fee Configuration State
  const [feeConfig, setFeeConfig] = useState({
    amount: 45000,
    termLabel: "Term 1, Academic Year 2026-27",
    dueDate: ""
  });

  useEffect(() => {
    const fetchStudentsAndConfig = async () => {
      try {
        const [snap, feeSnap] = await Promise.all([
          getDocs(query(collection(db, "users"), where("role", "==", "student"))),
          getDoc(doc(db, "fee_structure", CLASSES[0]))
        ]);

        if (feeSnap.exists()) {
          const fc = feeSnap.data();
          setFeeConfig((prev) => ({
            amount: fc.amount ?? prev.amount,
            termLabel: fc.term || prev.termLabel,
            dueDate: fc.dueDate || ""
          }));
        }

        const studentData = snap.docs.map((d) => ({
          id: d.id,
          ...d.data(),
          feeStatus: d.data().feeStatus || "Pending"
        }));

        studentData.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
        setStudents(studentData);
      } catch (err) {
        console.error("Error fetching students:", err);
        pushToast("Error", "Could not load student financial data.", "error");
      } finally {
        setLoading(false);
      }
    };
    fetchStudentsAndConfig();
  }, [pushToast]);

  const filteredStudents = students.filter((student) => {
    const matchesSearch =
      (student.name || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (student.rollNo || "").toString().includes(searchQuery);
    const matchesClass = classFilter === "All" || student.classAssigned === classFilter;
    return matchesSearch && matchesClass;
  });

  const pendingCount = students.filter((s) => s.feeStatus !== "Paid").length;
  const paidCount = students.length - pendingCount;

  // Broadcast New Fee Settings to ALL Classes
  const updateGlobalFeeStructure = async () => {
    if (!feeConfig.dueDate) {
      pushToast("Missing Date", "Please select a Due Date before saving.", "error");
      return;
    }

    setIsSavingSettings(true);
    try {
      const promises = CLASSES.map((className) =>
        setDoc(
          doc(db, "fee_structure", className),
          {
            amount: Number(feeConfig.amount),
            term: feeConfig.termLabel,
            termId: "2026-27-term1",
            dueDate: feeConfig.dueDate
          },
          { merge: true }
        )
      );

      await Promise.all(promises);
      pushToast("Success", "Global fee structure and due date updated!", "success");
    } catch (err) {
      console.error(err);
      pushToast("Error", "Failed to update fee structures.", "error");
    } finally {
      setIsSavingSettings(false);
    }
  };

  const executeGlobalAlert = async () => {
    const pendingStudents = students.filter((s) => s.feeStatus !== "Paid");
    setConfirmAlertOpen(false);
    if (pendingStudents.length === 0) return;

    setIsAlerting(true);
    try {
      const noticePromises = pendingStudents.map((student) =>
        addDoc(collection(db, "notices"), {
          recipientId: student.id,
          recipientClass: student.classAssigned,
          title: "Fee Payment Reminder",
          message: `This is an automated reminder that your academic fees are pending. Please pay before ${feeConfig.dueDate || "the deadline"} via the Fee Portal to avoid penalties.`,
          type: "urgent",
          timestamp: serverTimestamp(),
          read: false
        })
      );

      await Promise.all(noticePromises);
      pushToast("Global Alerts Sent", `Successfully notified ${pendingStudents.length} students.`, "success");
    } catch (err) {
      console.error(err);
      pushToast("Alert Failed", "Failed to send notifications. Try again.", "error");
    } finally {
      setIsAlerting(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in pb-12">
      <PageHeader
        title="Fee Management & Tracking"
        subtitle="Track term payments, configure school-wide fee deadlines, and dispatch automated balance reminders."
        actions={
          <button
            type="button"
            onClick={() => {
              if (pendingCount === 0) {
                pushToast("All Clear!", "All students have paid their fees.", "success");
                return;
              }
              setConfirmAlertOpen(true);
            }}
            disabled={isAlerting || pendingCount === 0}
            className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-medium text-sm shadow-xs transition-colors"
          >
            {isAlerting ? <Loader2 size={16} className="animate-spin" /> : <BellRing size={16} />}
            {isAlerting ? "Sending Alerts..." : `Alert Pending (${pendingCount})`}
          </button>
        }
      />

      {/* KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Total Students" value={students.length} icon={Users} tone="indigo" loading={loading} />
        <StatCard label="Paid in Full" value={paidCount} icon={CheckCircle2} tone="emerald" loading={loading} />
        <StatCard label="Pending Fees" value={pendingCount} icon={AlertTriangle} tone="amber" loading={loading} />
      </div>

      {/* GLOBAL SETTINGS CARD */}
      <div className="surface-card p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <Settings size={16} />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Global Fee Parameters</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">Applies across all classes from Nursery to Class 10</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-3">
            <label htmlFor={`${baseId}-amount`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Fee Amount (₹)
            </label>
            <input
              id={`${baseId}-amount`}
              type="number"
              value={feeConfig.amount}
              onChange={(e) => setFeeConfig({ ...feeConfig, amount: e.target.value })}
              className="control-input tabular-nums"
            />
          </div>
          <div className="md:col-span-4">
            <label htmlFor={`${baseId}-term`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Term Description
            </label>
            <input
              id={`${baseId}-term`}
              type="text"
              value={feeConfig.termLabel}
              onChange={(e) => setFeeConfig({ ...feeConfig, termLabel: e.target.value })}
              className="control-input"
            />
          </div>
          <div className="md:col-span-3">
            <label htmlFor={`${baseId}-due`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Due Date
            </label>
            <input
              id={`${baseId}-due`}
              type="date"
              value={feeConfig.dueDate}
              onChange={(e) => setFeeConfig({ ...feeConfig, dueDate: e.target.value })}
              className="control-input"
            />
          </div>
          <div className="md:col-span-2">
            <button
              type="button"
              onClick={updateGlobalFeeStructure}
              disabled={isSavingSettings}
              className="btn-primary w-full h-10"
            >
              {isSavingSettings ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
              {isSavingSettings ? "Saving..." : "Save"}
            </button>
          </div>
        </div>
      </div>

      {/* Filter & Student Roster */}
      <div className="surface-card overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="search"
              aria-label="Search student by name or roll number"
              placeholder="Search student by name or roll number..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="control-input pl-9"
            />
          </div>

          <div className="relative w-full sm:w-56">
            <Filter size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <select
              aria-label="Filter by class"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="control-input pl-9 pr-8 appearance-none cursor-pointer"
            >
              <option value="All">All Classes</option>
              {CLASSES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          </div>
        </div>

        <div className="p-5">
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} lines={1} />)}
            </div>
          ) : filteredStudents.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No matching students"
              description="Adjust your search query or class filter to view student fee statuses."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {filteredStudents.map((student) => (
                <div
                  key={student.id}
                  className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 flex items-center justify-between gap-3 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors"
                >
                  <div className="min-w-0">
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {student.name || "Unknown Student"}
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      {student.classAssigned} &bull; Roll {student.rollNo}
                    </p>
                  </div>
                  <StatusBadge tone={student.feeStatus === "Paid" ? "emerald" : "amber"} dot>
                    {student.feeStatus === "Paid" ? "Paid" : "Pending"}
                  </StatusBadge>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmAlertOpen}
        title="Send global fee reminder?"
        description={`Send an urgent fee payment notice to all ${pendingCount} students with pending balances?`}
        confirmLabel={`Notify ${pendingCount} Students`}
        tone="rose"
        onCancel={() => setConfirmAlertOpen(false)}
        onConfirm={executeGlobalAlert}
      />
    </div>
  );
}
