import React, { useEffect, useState } from "react";
import { collection, query, where, getDocs } from "firebase/firestore";
import { CalendarDays, CheckCircle2, Percent } from "lucide-react";
import { db } from "../../firebase";
import { PageHeader, StatCard, StatusBadge, EmptyState, SkeletonCard } from "../ui";
import { formatDate } from "../../lib/format";

export default function StudentRecords({ profile }) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchLogs = async () => {
      const q = query(
        collection(db, "attendance_logs"),
        where("class", "==", profile.classAssigned)
      );
      const snapshot = await getDocs(q);
      const studentRoll = Number(profile.rollNo);

      const data = snapshot.docs.map((d) => {
        const presentList = Array.isArray(d.data().present_students)
          ? d.data().present_students.map(Number)
          : [];
        const isPresent = presentList.includes(studentRoll);

        return {
          id: d.id,
          date: d.data().date,
          status: isPresent ? "Present" : "Absent",
          teacher: d.data().teacher_name,
        };
      });

      setLogs(data.sort((a, b) => new Date(b.date) - new Date(a.date)));
      setLoading(false);
    };
    fetchLogs();
  }, [profile.classAssigned, profile.rollNo]);

  const presentCount = logs.filter((l) => l.status === "Present").length;
  const pct = logs.length > 0 ? Math.round((presentCount / logs.length) * 100) : 100;

  return (
    <div className="space-y-6 animate-in fade-in pb-12">
      <PageHeader
        title="My Daily Attendance Records"
        subtitle="Chronological register of daily attendance sessions recorded by your class faculty."
        badge={
          <StatusBadge tone="indigo">
            {profile.classAssigned || "Student"} • Roll {profile.rollNo}
          </StatusBadge>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Sessions Marked"
          value={logs.length}
          loading={loading}
          icon={CalendarDays}
          tone="indigo"
          meta="Total school days logged"
        />
        <StatCard
          label="Days Present"
          value={presentCount}
          loading={loading}
          icon={CheckCircle2}
          tone="emerald"
          meta={`${Math.max(0, logs.length - presentCount)} absent`}
        />
        <StatCard
          label="Attendance Percentage"
          value={`${pct}%`}
          loading={loading}
          icon={Percent}
          tone={pct < 75 && logs.length > 0 ? "rose" : "emerald"}
          meta={pct < 75 && logs.length > 0 ? "Below 75% requirement" : "On track"}
        />
      </div>

      <div className="surface-card p-5 md:p-6 space-y-3">
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <SkeletonCard key={i} lines={1} hasIcon={false} />
            ))}
          </div>
        ) : logs.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            title="No records found"
            description="Attendance entries will appear here once your teacher starts marking them."
          />
        ) : (
          logs.map((log) => (
            <div
              key={log.id}
              className="surface-subtle flex justify-between items-center p-4 rounded-xl"
            >
              <div>
                <h4 className="font-semibold text-sm text-slate-900 dark:text-white tabular-nums">
                  {formatDate(log.date)}
                </h4>
                {log.teacher && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Marked by {log.teacher}
                  </p>
                )}
              </div>
              <StatusBadge
                tone={log.status === "Present" ? "emerald" : "rose"}
                dot
                size="md"
              >
                {log.status}
              </StatusBadge>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
