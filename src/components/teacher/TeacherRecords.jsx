import React, { useEffect, useState, useMemo } from "react";
import { collection, query, where, onSnapshot, doc, updateDoc, serverTimestamp } from "firebase/firestore";
import { Clock, Edit2, CheckCircle2, ChevronLeft, CalendarDays, Lock, ChevronRight } from "lucide-react";
import { db } from "../../firebase";
import { PageHeader, StatusBadge, EmptyState, SkeletonCard } from "../ui";
import { formatDate } from "../../lib/format";
import { useNotifications } from "../../contexts/NotificationContext";
import { useClassMeta, rollNumbersFor } from "../../lib/useClassMeta";
import { getLocalDateStr } from "../../lib/proxyEngine";

export default function TeacherRecords({ profile }) {
  const [homeroomLogs, setHomeroomLogs] = useState([]);
  const [markedByMeLogs, setMarkedByMeLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  // Drill-down view state
  const [selectedId, setSelectedId] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editMap, setEditMap] = useState({});
  const [saving, setSaving] = useState(false);

  const { pushToast } = useNotifications();

  // 1. Dual-Query Listener: Listen to both homeroom class logs and logs marked by this teacher
  useEffect(() => {
    let unsubHomeroom = () => {};
    let unsubMarked = () => {};

    if (profile.classAssigned && profile.classAssigned !== "None") {
      const qHomeroom = query(
        collection(db, "attendance_logs"),
        where("class", "==", profile.classAssigned)
      );
      unsubHomeroom = onSnapshot(
        qHomeroom,
        (snap) => {
          setHomeroomLogs(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
          setLoading(false);
        },
        (err) => {
          console.error("Homeroom logs error:", err);
          setLoading(false);
        }
      );
    }

    const qMarked = query(
      collection(db, "attendance_logs"),
      where("markedByUid", "==", profile.uid)
    );
    unsubMarked = onSnapshot(
      qMarked,
      (snap) => {
        setMarkedByMeLogs(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      (err) => {
        console.error("Marked-by logs error:", err);
        setLoading(false);
      }
    );

    return () => {
      unsubHomeroom();
      unsubMarked();
    };
  }, [profile.classAssigned, profile.uid]);

  // Merge and deduplicate records, sorting by date descending
  const logs = useMemo(() => {
    const map = new Map();
    [...homeroomLogs, ...markedByMeLogs].forEach((log) => {
      map.set(log.id, log);
    });
    const list = Array.from(map.values());
    list.sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));
    return list;
  }, [homeroomLogs, markedByMeLogs]);

  const selectedLog = logs.find((l) => l.id === selectedId);

  const activeClassTarget =
    selectedLog?.class ||
    (profile.classAssigned !== "None" ? profile.classAssigned : "Class 1");
  const meta = useClassMeta(activeClassTarget);
  const maxRollPresent = selectedLog?.present_students?.length
    ? Math.max(...selectedLog.present_students)
    : 0;
  const effectiveStrength = Math.max(meta.strength || 0, maxRollPresent, 30);
  const rollNumbers = rollNumbersFor(effectiveStrength);

  // Security Check: Only allow editing if the record was created today
  const todayStr = getLocalDateStr();
  const isTodayRecord =
    selectedLog?.dateStr === todayStr ||
    Boolean(selectedLog?.date && selectedLog.date.startsWith(todayStr));

  const startEdit = () => {
    if (!isTodayRecord) {
      pushToast(
        "Modification Restricted",
        "You can only edit attendance records for today. Past records are locked.",
        "error"
      );
      return;
    }
    const map = {};
    rollNumbers.forEach((n) => {
      map[n] = selectedLog.present_students?.some((r) => Number(r) === Number(n)) || false;
    });
    setEditMap(map);
    setIsEditing(true);
  };

  const saveEdit = async () => {
    if (!isTodayRecord) {
      pushToast(
        "Modification Restricted",
        "You can only edit attendance records for today. Past records are locked.",
        "error"
      );
      setIsEditing(false);
      return;
    }

    setSaving(true);
    try {
      const updatedPresent = Object.keys(editMap)
        .filter((k) => editMap[k])
        .map(Number);
      await updateDoc(doc(db, "attendance_logs", selectedId), {
        present_students: updatedPresent,
        status: "Edited Record",
        lastEditedBy: profile.name,
        lastEditedUid: profile.uid,
        lastEditedAt: serverTimestamp(),
      });
      pushToast(
        "Record Updated",
        "Today's attendance changes have been saved securely.",
        "success"
      );
      setIsEditing(false);
    } catch (err) {
      console.error(err);
      pushToast("Error", "Could not update the record. Please try again.", "error");
    }
    setSaving(false);
  };

  // ---------------------------------------------------------------------------
  // DETAILED DRILL-DOWN VIEW
  // ---------------------------------------------------------------------------
  if (selectedLog) {
    const isProxyRecord =
      selectedLog.isProxy ||
      selectedLog.status === "Proxy Record" ||
      (selectedLog.teacher_name && selectedLog.teacher_name.includes("Proxy"));
    const presentCount = selectedLog.present_students?.length || 0;

    return (
      <div className="space-y-6 animate-in fade-in pb-12">
        <div className="surface-card p-5 md:p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-5">
            <div className="flex items-start sm:items-center gap-3.5">
              <button
                type="button"
                onClick={() => {
                  setSelectedId(null);
                  setIsEditing(false);
                }}
                className="btn-secondary h-9 px-2.5 shrink-0"
                aria-label="Back to records list"
              >
                <ChevronLeft size={16} /> Back
              </button>
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <StatusBadge tone="indigo">{selectedLog.class}</StatusBadge>
                  {isProxyRecord && <StatusBadge tone="amber">Proxy Record</StatusBadge>}
                  {selectedLog.status === "Edited Record" && (
                    <StatusBadge tone="sky">Edited</StatusBadge>
                  )}
                </div>
                <h2 className="text-xl font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <CalendarDays className="text-indigo-600 dark:text-indigo-400" size={20} />
                  {formatDate(selectedLog.date)}
                </h2>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                  {presentCount} / {effectiveStrength} Present • Marked by:{" "}
                  {selectedLog.teacher_name || selectedLog.markedByName || "Faculty"}
                </p>
              </div>
            </div>

            {isTodayRecord ? (
              !isEditing && (
                <button
                  type="button"
                  onClick={startEdit}
                  className="btn-primary h-10 text-xs shrink-0"
                >
                  <Edit2 size={15} /> Edit Today's Record
                </button>
              )
            ) : (
              <StatusBadge tone="slate" icon={Lock} size="md">
                Past Record (Locked)
              </StatusBadge>
            )}
          </div>

          {isEditing && isTodayRecord && (
            <div className="bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-800/60 rounded-xl px-4 py-3 text-xs font-medium text-indigo-800 dark:text-indigo-200">
              Tap roll numbers to toggle between Present (green) and Absent (unselected), then click Save Changes.
            </div>
          )}

          {/* Roll Status Grid */}
          <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 gap-2.5">
            {rollNumbers.map((num) => {
              if (isEditing && isTodayRecord) {
                return (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setEditMap((prev) => ({ ...prev, [num]: !prev[num] }))}
                    aria-pressed={Boolean(editMap[num])}
                    className={`h-12 rounded-lg text-sm font-semibold border tabular-nums transition-colors ${
                      editMap[num]
                        ? "bg-emerald-600 border-emerald-600 text-white"
                        : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-indigo-400"
                    }`}
                  >
                    {num}
                  </button>
                );
              }
              const isPresent = selectedLog.present_students?.some(
                (r) => Number(r) === Number(num)
              );
              return (
                <div
                  key={num}
                  className={`h-12 rounded-lg text-sm font-semibold border tabular-nums flex items-center justify-center ${
                    isPresent
                      ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300"
                      : "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300"
                  }`}
                >
                  {num}
                </div>
              );
            })}
          </div>

          {isEditing && isTodayRecord && (
            <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="btn-secondary h-10 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveEdit}
                disabled={saving}
                className="btn-primary h-10 text-xs"
              >
                {saving ? "Saving..." : <>Save Changes <CheckCircle2 size={15} /></>}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // LIST VIEW (DEFAULT)
  // ---------------------------------------------------------------------------
  return (
    <div className="space-y-6 animate-in fade-in pb-12">
      <PageHeader
        title="Attendance Records"
        subtitle="Logs for your homeroom class and any proxy roll-call sessions you marked."
        badge={<StatusBadge tone="indigo">{logs.length} Records</StatusBadge>}
      />

      <div className="surface-card p-5 md:p-6 space-y-3">
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <SkeletonCard key={i} lines={2} hasIcon={false} />
            ))}
          </div>
        ) : logs.length === 0 ? (
          <EmptyState
            icon={Clock}
            title="No Records"
            description="No attendance logs have been recorded for your class or by you yet."
          />
        ) : (
          logs.map((log) => {
            const isToday = log.date ? log.date.startsWith(todayStr) : false;
            const isProxy =
              log.isProxy ||
              log.status === "Proxy Record" ||
              (log.teacher_name && log.teacher_name.includes("Proxy"));
            const markedByMe = log.markedByUid === profile.uid || log.teacherUid === profile.uid;

            return (
              <button
                key={log.id}
                type="button"
                onClick={() => setSelectedId(log.id)}
                className="w-full p-4 rounded-xl surface-subtle hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors flex flex-col sm:flex-row justify-between sm:items-center text-left gap-3 group"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge tone="indigo">{log.class}</StatusBadge>
                    <p className="font-semibold text-slate-900 dark:text-white text-base group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                      {formatDate(log.date)}
                    </p>
                    {isToday && (
                      <StatusBadge tone="emerald" dot>
                        Today (Editable)
                      </StatusBadge>
                    )}
                    {isProxy && (
                      <StatusBadge tone="amber">
                        {markedByMe
                          ? "Proxy Marked by You"
                          : `Proxy by ${log.markedByName || log.teacher_name}`}
                      </StatusBadge>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Marked by:{" "}
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {log.teacher_name || log.markedByName || "Faculty"}
                    </span>
                    {log.status === "Edited Record" && " • Edited Record"}
                  </p>
                </div>

                <div className="flex items-center gap-2 self-start sm:self-auto">
                  <StatusBadge tone="indigo" size="md">
                    <span className="tabular-nums">
                      {log.present_students?.length || 0} Present
                    </span>
                  </StatusBadge>
                  <ChevronRight
                    size={16}
                    className="text-slate-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors"
                  />
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
