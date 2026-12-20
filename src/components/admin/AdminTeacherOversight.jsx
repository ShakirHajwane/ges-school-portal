// C:\SchoolKEM\src\components\admin\AdminTeacherOversight.jsx
import React, { useState, useEffect, useMemo, useId } from "react";
import {
  collection, query, orderBy, onSnapshot, getDocs, where,
  doc, updateDoc, addDoc, serverTimestamp, limit
} from "firebase/firestore";
import {
  BookOpenCheck, Filter, Printer, UserSquare2, Check, Minus,
  GraduationCap, FileText, FileSpreadsheet, ChevronDown, BookMarked,
  Clock, CheckCircle2, XCircle, AlertTriangle, MessageSquare, LogOut,
  Users, ArrowUpRight, Edit2, Wrench, UserCheck, RefreshCw, ArrowRightLeft, Layers
} from "lucide-react";
import { db, CLASSES } from "../../firebase";
import { formatDate } from "../../lib/format";
import { useNotifications } from "../../contexts/NotificationContext";
import {
  getLocalDateStr,
  getDayNameFromDateStr,
  loadActiveTimetables,
  buildDailyScheduleIndex,
  rankSubstituteCandidates,
  syncAdminDailyProxies,
  manualReassignProxy,
} from "../../lib/proxyEngine";
import { PageHeader, StatCard, StatusBadge, EmptyState, SkeletonCard, ModalShell } from "../ui";

// Export tools
import * as XLSX from "xlsx";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

function format24to12(time24) {
  if (!time24) return "";
  const [hStr, mStr] = time24.split(":");
  let h = parseInt(hStr, 10);
  const m = mStr || "00";
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${String(h).padStart(2, "0")}:${m} ${ampm}`;
}

function format12to24(time12) {
  if (!time12 || time12 === "—" || time12 === "â€”" || time12 === "Auto-Absent") return "";
  const match = time12.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (!match) return "";
  let h = parseInt(match[1], 10);
  const m = match[2];
  const ampm = match[3].toUpperCase();
  if (ampm === "PM" && h < 12) h += 12;
  if (ampm === "AM" && h === 12) h = 0;
  return `${String(h).padStart(2, "0")}:${m}`;
}

export default function AdminTeacherOversight({ profile }) {
  const baseId = useId();
  const [activeTab, setActiveTab] = useState("attendance");
  const { pushToast } = useNotifications();

  const [logs, setLogs] = useState([]);
  const [staffAttendance, setStaffAttendance] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [studentProfiles, setStudentProfiles] = useState([]);
  const [allAttendanceLogs, setAllAttendanceLogs] = useState([]);
  const [proxyAssignments, setProxyAssignments] = useState([]);
  const [activeTimetables, setActiveTimetables] = useState(null);
  const [loading, setLoading] = useState(true);
  const [academicYear, setAcademicYear] = useState("2026-27");

  const [filterTeacher, setFilterTeacher] = useState("All");
  const [filterClass, setFilterClass] = useState("All");
  const [filterMonth, setFilterMonth] = useState(() => new Date().toISOString().slice(0, 7));

  const todayStr = useMemo(() => getLocalDateStr(), []);
  const [filterDate, setFilterDate] = useState(todayStr);
  const [statusFilter, setStatusFilter] = useState("All");

  const [filterDailyDate, setFilterDailyDate] = useState(todayStr);
  const [dailyStatusFilter, setDailyStatusFilter] = useState("All");
  const [selectedClassDetail, setSelectedClassDetail] = useState(null);

  const [selectedLog, setSelectedLog] = useState(null);
  const [selectedReason, setSelectedReason] = useState(null);
  const [showGenerateMenu, setShowGenerateMenu] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportingStaff, setExportingStaff] = useState(false);

  const [editingPunch, setEditingPunch] = useState(null);
  const [overrideCheckIn, setOverrideCheckIn] = useState("");
  const [overrideCheckOut, setOverrideCheckOut] = useState("");
  const [overrideStatus, setOverrideStatus] = useState("Present");
  const [overrideReason, setOverrideReason] = useState("");
  const [savingOverride, setSavingOverride] = useState(false);

  const [syncingProxies, setSyncingProxies] = useState(false);
  const [editingProxySlot, setEditingProxySlot] = useState(null);
  const [selectedSubstituteUid, setSelectedSubstituteUid] = useState("");
  const [savingProxySwap, setSavingProxySwap] = useState(false);

  useEffect(() => {
    const unsubConfig = onSnapshot(doc(db, "school_config", "general"), (snap) => {
      if (snap.exists() && snap.data().academicYear) {
        setAcademicYear(snap.data().academicYear);
      }
    });

    const qTeachers = query(collection(db, "users"), where("role", "==", "staff"));
    const unsubTeachers = onSnapshot(qTeachers, (snap) => {
      const list = snap.docs
        .map((d) => ({ uid: d.id, ...d.data() }))
        .filter((u) => u.status !== "pending" && u.active !== false);
      list.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
      setTeachers(list);
    });

    const qLogs = query(collection(db, "teacher_logs"), orderBy("timestamp", "desc"), limit(100));
    const unsubLogs = onSnapshot(qLogs, (snap) => {
      setLogs(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setLoading(false);
    }, (err) => {
      console.error("Logs listener error:", err);
      setLoading(false);
    });

    const qAtt = query(collection(db, "teacher_attendance"), orderBy("timestamp", "desc"), limit(250));
    const unsubAtt = onSnapshot(qAtt, (snap) => {
      setStaffAttendance(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });

    const qStudents = query(collection(db, "student_profiles"));
    const unsubStudents = onSnapshot(qStudents, (snap) => {
      setStudentProfiles(snap.docs.map((d) => ({ uid: d.id, ...d.data() })));
    });

    const qStudentLogs = query(collection(db, "attendance_logs"), orderBy("timestamp", "desc"), limit(500));
    const unsubStudentLogs = onSnapshot(qStudentLogs, (snap) => {
      setAllAttendanceLogs(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });

    loadActiveTimetables().then((tt) => setActiveTimetables(tt));

    return () => {
      unsubConfig();
      unsubTeachers();
      unsubLogs();
      unsubAtt();
      unsubStudents();
      unsubStudentLogs();
    };
  }, []);

  useEffect(() => {
    const targetDate = filterDate || todayStr;
    const qProxies = query(collection(db, "proxy_assignments"), where("dateStr", "==", targetDate));
    const unsubProxies = onSnapshot(qProxies, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => {
        if (Number(a.periodNumber) !== Number(b.periodNumber)) {
          return Number(a.periodNumber) - Number(b.periodNumber);
        }
        return (a.className || "").localeCompare(b.className || "");
      });
      setProxyAssignments(list);
    });
    return () => unsubProxies();
  }, [filterDate, todayStr]);

  const getTimeString = (record) => {
    if (!record) return "—";
    if (record.punchTime) return record.punchTime;
    if (record.timestamp && typeof record.timestamp.toDate === "function") {
      return record.timestamp.toDate().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    }
    return "—";
  };

  const resolveRecordStatus = (record) => {
    if (!record) return "Absent";
    if (record.status === "Present") return "Present";
    if (record.status === "Late" || record.isLate) return "Late";
    if (record.status === "Absent") return "Absent";

    if (record.timestamp && typeof record.timestamp.toDate === "function") {
      const d = record.timestamp.toDate();
      const mins = d.getHours() * 60 + d.getMinutes();
      if (mins <= 450) return "Present";
      if (mins <= 510) return "Late";
      return "Absent";
    }
    return "Present";
  };

  const fullReconciledAttendanceForDate = useMemo(() => {
    const targetDate = filterDate || todayStr;
    const isToday = targetDate === todayStr;

    const now = new Date();
    const currentMins = now.getHours() * 60 + now.getMinutes();
    const isPastCutoff = isToday ? currentMins > 510 : true;

    const dateRecordsMap = new Map();
    staffAttendance.forEach((rec) => {
      if (rec.dateStr === targetDate) {
        dateRecordsMap.set(rec.teacherUid, rec);
      }
    });

    return teachers.map((teacher) => {
      const rec = dateRecordsMap.get(teacher.uid);
      let status = "Absent";
      let isUnpunched = false;
      let timeStr = "—";
      let checkOutStr = "—";
      let isEarly = false;
      let earlyReason = "";
      let reason = "";
      let adminAdjusted = false;
      let adjustmentReason = "";

      if (rec) {
        status = resolveRecordStatus(rec);
        timeStr = getTimeString(rec);
        checkOutStr = rec.checkOutTime || "—";
        isEarly = !!rec.isEarlyDeparture;
        earlyReason = rec.earlyDepartureReason || "";
        reason = rec.reason || "";
        adminAdjusted = !!rec.adminAdjusted;
        adjustmentReason = rec.adjustmentReason || "";
      } else {
        isUnpunched = true;
        status = isPastCutoff ? "Absent" : "Pending";
      }

      return {
        id: rec?.id || `unpunched_${teacher.uid}_${targetDate}`,
        teacherUid: teacher.uid,
        teacherName: teacher.name || "Faculty Member",
        classAssigned: teacher.classAssigned || "None",
        dateStr: targetDate,
        timePunched: timeStr,
        checkOutTime: checkOutStr,
        isEarlyDeparture: isEarly,
        earlyDepartureReason: earlyReason,
        status,
        isUnpunched,
        reason,
        adminAdjusted,
        adjustmentReason,
        rawRecord: rec || null
      };
    });
  }, [teachers, staffAttendance, filterDate, todayStr]);

  const reconciledAttendance = useMemo(() => {
    let filtered = fullReconciledAttendanceForDate;
    if (filterTeacher !== "All") filtered = filtered.filter((row) => row.teacherUid === filterTeacher);
    if (statusFilter !== "All") filtered = filtered.filter((row) => row.status === statusFilter);
    return filtered;
  }, [fullReconciledAttendanceForDate, filterTeacher, statusFilter]);

  const attendanceMetrics = useMemo(() => {
    let presentCount = 0;
    let lateCount = 0;
    let absentCount = 0;
    let earlyCount = 0;

    fullReconciledAttendanceForDate.forEach((item) => {
      if (item.status === "Present") presentCount++;
      else if (item.status === "Late") lateCount++;
      else if (item.status === "Absent") absentCount++;

      if (item.isEarlyDeparture) earlyCount++;
    });

    return {
      total: teachers.length,
      present: presentCount,
      late: lateCount,
      absent: absentCount,
      early: earlyCount
    };
  }, [fullReconciledAttendanceForDate, teachers.length]);

  const dailyScheduleAndLoads = useMemo(() => {
    const targetDate = filterDate || todayStr;
    const dayName = getDayNameFromDateStr(targetDate);
    if (!activeTimetables || teachers.length === 0) {
      return { dayName, teacherBusyMap: new Map(), teacherLoads: [], unavailableUidSet: new Set() };
    }

    const { teacherBusyMap } = buildDailyScheduleIndex(teachers, activeTimetables, dayName);

    const unavailableUidSet = new Set();
    fullReconciledAttendanceForDate.forEach((row) => {
      if (row.status === "Absent" || row.status === "Pending") {
        unavailableUidSet.add(row.teacherUid);
      } else if (row.checkOutTime && row.checkOutTime !== "—" && row.checkOutTime !== "â€”") {
        unavailableUidSet.add(row.teacherUid);
      }
    });

    const teacherLoads = teachers.map((t) => {
      const attRow = fullReconciledAttendanceForDate.find((r) => r.teacherUid === t.uid);
      const regularCount = (teacherBusyMap.get(t.uid) || new Map()).size;
      const proxyCount = proxyAssignments.filter((p) => p.proxyTeacherUid === t.uid && p.status !== "Cancelled").length;

      return {
        uid: t.uid,
        name: t.name || "Faculty",
        classAssigned: t.classAssigned || "None",
        status: attRow?.status || "Pending",
        isUnpunched: !!attRow?.isUnpunched,
        regularCount,
        proxyCount,
        totalLoad: regularCount + proxyCount,
      };
    });

    teacherLoads.sort((a, b) => {
      const aPresent = a.status === "Present" || a.status === "Late";
      const bPresent = b.status === "Present" || b.status === "Late";
      if (aPresent !== bPresent) return aPresent ? -1 : 1;
      if (a.totalLoad !== b.totalLoad) return a.totalLoad - b.totalLoad;
      return a.name.localeCompare(b.name);
    });

    return { dayName, teacherBusyMap, teacherLoads, unavailableUidSet };
  }, [filterDate, todayStr, activeTimetables, teachers, fullReconciledAttendanceForDate, proxyAssignments]);

  const handleAdminSyncProxies = async (silent = false) => {
    if (teachers.length === 0) return;
    setSyncingProxies(true);
    try {
      const res = await syncAdminDailyProxies({
        dateStr: filterDate || todayStr,
        reconciledAttendance: fullReconciledAttendanceForDate,
        teachers,
        adminName: profile?.name || "Administrator",
      });

      if (!silent) {
        if (res.assignedCount > 0) {
          pushToast(
            "Proxies Assigned & Push Sent",
            `${res.assignedCount} new proxy slot(s) calculated by lowest daily load and pushed to teachers.${res.keptCount > 0 ? ` (${res.keptCount} existing locked)` : ""}`,
            "success"
          );
        } else if (res.keptCount > 0) {
          pushToast(
            "Proxies Verified (Locked)",
            `All ${res.keptCount} proxy lecture(s) are already optimally assigned. No changes needed.`,
            "info"
          );
        } else if (res.absentTeacherCount === 0) {
          pushToast("No Absent Faculty", "All scheduled teachers are present or pending before cutoff.", "info");
        } else {
          pushToast("Sync Complete", `Checked ${res.absentTeacherCount} absent teacher(s).`, "info");
        }
      }
    } catch (err) {
      console.error("Proxy sync error:", err);
      if (!silent) {
        pushToast("Proxy Sync Error", err.message || "Could not sync proxy assignments.", "error");
      }
    } finally {
      setSyncingProxies(false);
    }
  };

  useEffect(() => {
    if (activeTab === "proxies" && teachers.length > 0 && fullReconciledAttendanceForDate.length > 0) {
      handleAdminSyncProxies(true);
    }
  }, [activeTab, filterDate, teachers.length]);

  const modalRankedCandidates = useMemo(() => {
    if (!editingProxySlot || !activeTimetables) return [];
    const otherProxies = proxyAssignments.filter((p) => p.id !== editingProxySlot.id);
    return rankSubstituteCandidates({
      absentTeacherUid: editingProxySlot.absentTeacherUid,
      className: editingProxySlot.className,
      periodNumber: editingProxySlot.periodNumber,
      subject: editingProxySlot.subject,
      teachers,
      unavailableUidSet: dailyScheduleAndLoads.unavailableUidSet,
      teacherBusyMap: dailyScheduleAndLoads.teacherBusyMap,
      existingProxiesToday: otherProxies,
    });
  }, [editingProxySlot, activeTimetables, proxyAssignments, teachers, dailyScheduleAndLoads]);

  const handleOpenProxyEditModal = (proxyRow) => {
    setEditingProxySlot(proxyRow);
    setSelectedSubstituteUid(proxyRow.proxyTeacherUid || "");
  };

  const handleSaveManualProxy = async (e) => {
    e.preventDefault();
    if (!editingProxySlot || !selectedSubstituteUid) return;

    const chosenCand =
      modalRankedCandidates.find((c) => c.uid === selectedSubstituteUid) ||
      teachers.find((t) => t.uid === selectedSubstituteUid);

    if (!chosenCand) return;

    setSavingProxySwap(true);
    try {
      const loadSnapshot = chosenCand.regularLecturesToday !== undefined
        ? {
            regularToday: chosenCand.regularLecturesToday,
            proxiesToday: chosenCand.proxiesAssignedToday + 1,
            totalToday: chosenCand.totalLoadToday + 1,
          }
        : null;

      const reasonStr = chosenCand.matchReason
        ? `Admin Selected • ${chosenCand.matchReason}`
        : "Manually assigned by Administrator";

      await manualReassignProxy({
        proxyId: editingProxySlot.id,
        newTeacherUid: chosenCand.uid,
        newTeacherName: chosenCand.name,
        loadSnapshot,
        matchReason: reasonStr,
      });

      pushToast(
        "Proxy Updated & Push Sent",
        `${chosenCand.name} is now assigned to ${editingProxySlot.className} (${editingProxySlot.periodLabel}).`,
        "success"
      );
      setEditingProxySlot(null);
    } catch (err) {
      console.error("Manual proxy update error:", err);
      pushToast("Update Failed", err.message || "Could not reassign proxy.", "error");
    } finally {
      setSavingProxySwap(false);
    }
  };

  const filteredLogs = logs.filter((log) => {
    const matchTeacher = filterTeacher === "All" || log.teacherUid === filterTeacher;
    const matchDate = !filterDate || log.dateStr === filterDate || log.logDate === filterDate;
    const matchClass = filterClass === "All" || log.targetClass === filterClass;
    return matchTeacher && matchDate && matchClass;
  });

  const handleOpenOverrideModal = (row) => {
    setEditingPunch(row);
    setOverrideCheckIn(format12to24(row.timePunched) || "07:30");
    setOverrideCheckOut(format12to24(row.checkOutTime) || "");
    setOverrideStatus(row.status === "Pending" ? "Present" : row.status);
    setOverrideReason(row.adjustmentReason || "");
  };

  const handleCheckInChange = (new24Time) => {
    setOverrideCheckIn(new24Time);
    if (!new24Time) return;
    const [h, m] = new24Time.split(":").map(Number);
    const mins = h * 60 + m;
    if (mins <= 450) setOverrideStatus("Present");
    else if (mins <= 510) setOverrideStatus("Late");
    else setOverrideStatus("Absent");
  };

  const handleSavePunchOverride = async (e) => {
    e.preventDefault();
    if (!editingPunch) return;
    setSavingOverride(true);

    try {
      const punchTime12 = format24to12(overrideCheckIn);
      const checkOutTime12 = overrideCheckOut ? format24to12(overrideCheckOut) : null;
      const isLate = overrideStatus === "Late";

      let isEarly = false;
      if (overrideCheckOut) {
        const [outH, outM] = overrideCheckOut.split(":").map(Number);
        const outTotalMins = outH * 60 + outM;
        const recordDate = new Date(editingPunch.dateStr);
        const isFriday = recordDate.getDay() === 5;
        const targetMins = isFriday ? 720 : 840;
        isEarly = outTotalMins < targetMins;
      }

      const payload = {
        teacherUid: editingPunch.teacherUid,
        teacherName: editingPunch.teacherName,
        dateStr: editingPunch.dateStr,
        punchTime: punchTime12 || "Manual Entry",
        checkOutTime: checkOutTime12,
        status: overrideStatus,
        isLate,
        isEarlyDeparture: isEarly,
        adminAdjusted: true,
        adjustmentReason: overrideReason.trim() || "Adjusted by Administrator (Network/Downtime Failsafe)",
        adjustedAt: serverTimestamp()
      };

      if (editingPunch.rawRecord?.id) {
        await updateDoc(doc(db, "teacher_attendance", editingPunch.rawRecord.id), payload);
      } else {
        payload.timestamp = serverTimestamp();
        await addDoc(collection(db, "teacher_attendance"), payload);
      }

      pushToast("Failsafe Override Saved", `Punched timestamp for ${editingPunch.teacherName} updated to ${punchTime12}.`, "success");
      setEditingPunch(null);
    } catch (err) {
      console.error("Override save error:", err);
      pushToast("Save Error", err.message || "Could not update punch record.", "error");
    } finally {
      setSavingOverride(false);
    }
  };

  const dailyClassesAttendance = useMemo(() => {
    const targetDate = filterDailyDate || todayStr;

    const dayLogsMap = new Map();
    allAttendanceLogs.forEach((log) => {
      const match = (log.date && log.date.startsWith(targetDate)) || log.dateStr === targetDate;
      if (match && log.class && !dayLogsMap.has(log.class)) {
        dayLogsMap.set(log.class, log);
      }
    });

    const classRosters = new Map();
    studentProfiles.forEach((st) => {
      if (st.classAssigned) {
        if (!classRosters.has(st.classAssigned)) classRosters.set(st.classAssigned, []);
        classRosters.get(st.classAssigned).push(st);
      }
    });

    const rows = CLASSES.map((className) => {
      const log = dayLogsMap.get(className);
      const roster = classRosters.get(className) || [];
      const enrolledCount = roster.length > 0 ? roster.length : 30;
      const isSubmitted = !!log;

      const presentList = Array.isArray(log?.present_students) ? log.present_students : [];
      const presentCount = presentList.length;
      const absentCount = isSubmitted ? Math.max(0, enrolledCount - presentCount) : enrolledCount;
      const percentage = isSubmitted && enrolledCount > 0 ? Math.round((presentCount / enrolledCount) * 100) : 0;
      const isProxy = !!(log?.isProxy || log?.status === "Proxy Record" || (log?.teacher_name && log.teacher_name.includes("Proxy")));

      return {
        className,
        date: targetDate,
        isSubmitted,
        logId: log?.id || null,
        logRecord: log || null,
        teacherName: log?.teacher_name || log?.markedByName || "Unassigned",
        isProxy,
        enrolledCount,
        presentCount,
        absentCount,
        presentStudents: presentList,
        roster,
        percentage,
        submissionTime: log?.timestamp?.toDate ? log.timestamp.toDate().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"
      };
    });

    if (dailyStatusFilter === "submitted") return rows.filter((r) => r.isSubmitted);
    if (dailyStatusFilter === "pending") return rows.filter((r) => !r.isSubmitted);
    return rows;
  }, [filterDailyDate, todayStr, allAttendanceLogs, studentProfiles, dailyStatusFilter]);

  const dailyOverallMetrics = useMemo(() => {
    let submittedClasses = 0;
    let totalEnrolled = 0;
    let totalPresent = 0;

    dailyClassesAttendance.forEach((c) => {
      totalEnrolled += c.enrolledCount;
      if (c.isSubmitted) {
        submittedClasses++;
        totalPresent += c.presentCount;
      }
    });

    const averageRate = totalEnrolled > 0 ? Math.round((totalPresent / totalEnrolled) * 100) : 0;

    return {
      totalClasses: CLASSES.length,
      submittedClasses,
      pendingClasses: Math.max(0, CLASSES.length - submittedClasses),
      totalEnrolled,
      totalPresent,
      averageRate
    };
  }, [dailyClassesAttendance]);

  const getAge = (dobString) => {
    if (!dobString) return "";
    const birthDate = new Date(dobString);
    if (isNaN(birthDate.getTime())) return "";
    const difference = Date.now() - birthDate.getTime();
    return Math.floor(difference / (1000 * 60 * 60 * 24 * 365.25)).toString();
  };

  const renderDivision = (div) => {
    if (!div || div === "None") return "No Div";
    return `Div ${div}`;
  };

  const exportStaffMonthlyReport = (type = "pdf") => {
    setExportingStaff(true);
    try {
      const targetMonth = filterMonth || new Date().toISOString().slice(0, 7);
      const [yearStr, monthStr] = targetMonth.split("-");
      const year = parseInt(yearStr);
      const month = parseInt(monthStr);
      const daysInMonth = new Date(year, month, 0).getDate();
      const monthRecords = staffAttendance.filter((r) => r.dateStr && r.dateStr.startsWith(targetMonth));

      const rows = teachers.map((teacher, idx) => {
        let presentDays = 0;
        let lateDays = 0;
        let earlyDepartures = 0;
        let absentDays = 0;

        for (let d = 1; d <= daysInMonth; d++) {
          const dateString = `${targetMonth}-${String(d).padStart(2, "0")}`;
          const rec = monthRecords.find((r) => r.teacherUid === teacher.uid && r.dateStr === dateString);
          if (rec) {
            if (rec.status === "Present") presentDays++;
            else if (rec.status === "Late") lateDays++;
            else absentDays++;

            if (rec.isEarlyDeparture) earlyDepartures++;
          }
        }

        return {
          srNo: idx + 1,
          name: teacher.name || "Faculty Member",
          assignedClass: teacher.classAssigned === "None" ? "Roaming Teacher" : teacher.classAssigned,
          present: presentDays,
          late: lateDays,
          earlyDepartures,
          absent: absentDays,
          totalWorked: presentDays + lateDays
        };
      });

      if (type === "excel") {
        const excelData = rows.map((r) => ({
          "Sr No": r.srNo,
          "Faculty Name": r.name,
          "Class / Role": r.assignedClass,
          "Days Present (On Time)": r.present,
          "Late Sign-ins": r.late,
          "Early Sign-outs": r.earlyDepartures,
          "Days Absent / Leave": r.absent,
          "Total Days Worked": r.totalWorked
        }));

        const ws = XLSX.utils.json_to_sheet(excelData);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Staff Attendance");
        XLSX.writeFile(wb, `GES_Staff_Payroll_Register_${targetMonth}.xlsx`);
        pushToast("Success", "Staff attendance Excel sheet downloaded.", "success");
      } else {
        const docPdf = new jsPDF("portrait", "mm", "a4");
        docPdf.setFontSize(16);
        docPdf.setTextColor(30, 41, 59);
        docPdf.text("G.E.S. Education Society", 14, 15);
        docPdf.setFontSize(11);
        docPdf.text(`Faculty Duty & Payroll Attendance: ${targetMonth} (${academicYear})`, 14, 22);

        const tableHeaders = [["Sr", "Faculty Name", "Class / Role", "Present", "Late", "Early Out", "Absent", "Total Days Worked"]];
        const tableBody = rows.map((r) => [r.srNo, r.name, r.assignedClass, r.present, r.late, r.earlyDepartures, r.absent, r.totalWorked]);

        autoTable(docPdf, {
          head: tableHeaders,
          body: tableBody,
          startY: 28,
          theme: "grid",
          headStyles: { fillColor: [79, 70, 229], textColor: [255, 255, 255], fontStyle: "bold" },
          styles: { fontSize: 8, cellPadding: 2 }
        });

        docPdf.save(`GES_Staff_Attendance_${targetMonth}.pdf`);
        pushToast("Success", "Staff attendance PDF register generated.", "success");
      }
    } catch (err) {
      console.error(err);
      pushToast("Export Failed", "Could not compile staff register.", "error");
    } finally {
      setExportingStaff(false);
    }
  };

  const compileStudentReport = async () => {
    if (filterClass === "All" || !filterMonth) {
      pushToast("Missing Filters", "Please choose a specific Class and Month to export.", "error");
      return null;
    }

    try {
      const qStudents = query(collection(db, "student_profiles"), where("classAssigned", "==", filterClass));
      const snapStudents = await getDocs(qStudents);

      const studentMap = {};
      let totalBoys = 0;
      let totalGirls = 0;
      let maxRoll = 0;

      snapStudents.docs.forEach((d) => {
        const data = d.data();
        if (data.rollNo) {
          const roll = Number(data.rollNo);
          if (roll > maxRoll) maxRoll = roll;
          const isGirl = data.gender?.toLowerCase() === "female";
          if (isGirl) totalGirls++;
          else totalBoys++;

          studentMap[roll] = {
            name: data.name || `Student ${roll}`,
            isGirl,
            dob: data.dob || "",
            grNo: data.grNo || ""
          };
        }
      });

      const rollNumbers = maxRoll > 0 ? Array.from({ length: maxRoll }, (_, i) => i + 1) : [];
      rollNumbers.forEach((roll) => {
        if (!studentMap[roll]) {
          studentMap[roll] = { name: `Student ${roll}`, isGirl: false, dob: "", grNo: "" };
          totalBoys++;
        }
      });

      const qAtt = query(collection(db, "attendance_logs"), where("class", "==", filterClass));
      const snapAtt = await getDocs(qAtt);
      const monthlyLogs = snapAtt.docs.map((d) => d.data()).filter((log) => log.date && log.date.startsWith(filterMonth));
      const workingDaysCount = monthlyLogs.length;

      if (workingDaysCount === 0) {
        pushToast("No Records", `No attendance logged for ${filterClass} in ${filterMonth}.`, "error");
        return null;
      }

      const [yearStr, monthStr] = filterMonth.split("-");
      const daysInMonth = new Date(parseInt(yearStr), parseInt(monthStr), 0).getDate();

      const dailyLogs = {};
      monthlyLogs.forEach((log) => {
        const day = new Date(log.date).getDate();
        dailyLogs[day] = log.present_students || [];
      });

      return { studentMap, rollNumbers, dailyLogs, daysInMonth, workingDaysCount, totalBoys, totalGirls };
    } catch (err) {
      console.error(err);
      pushToast("Export Error", "Failed to compile attendance data.", "error");
      return null;
    }
  };

  const exportExcel = async () => {
    setIsExporting(true);
    setShowGenerateMenu(false);

    try {
      const data = await compileStudentReport();
      if (!data) {
        setIsExporting(false);
        return;
      }

      const { studentMap, rollNumbers, dailyLogs, daysInMonth, workingDaysCount } = data;
      const excelRows = rollNumbers.map((roll) => {
        const s = studentMap[roll];
        let presentCount = 0;
        const rowData = { "GR No.": s.grNo, "Roll No": roll, "Student Name": s.name };

        for (let i = 1; i <= daysInMonth; i++) {
          if (dailyLogs[i]) {
            const isP = dailyLogs[i].includes(roll);
            rowData[`Day ${i}`] = isP ? "P" : "A";
            if (isP) presentCount++;
          } else {
            rowData[`Day ${i}`] = "-";
          }
        }

        rowData["Total Present"] = presentCount;
        rowData["DOB"] = s.dob || "-";
        rowData["Age"] = getAge(s.dob) || "-";
        rowData["Remarks"] = presentCount / workingDaysCount < 0.75 ? "Defaulter" : "";
        return rowData;
      });

      const worksheet = XLSX.utils.json_to_sheet(excelRows);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Attendance Register");
      XLSX.writeFile(workbook, `GES_Register_${filterClass}_${filterMonth}.xlsx`);
      pushToast("Success", "Excel spreadsheet downloaded.", "success");
    } catch (err) {
      console.error(err);
      pushToast("Error", "Could not generate Excel export.", "error");
    } finally {
      setIsExporting(false);
    }
  };

  const exportPDF = async () => {
    setIsExporting(true);
    setShowGenerateMenu(false);

    try {
      const data = await compileStudentReport();
      if (!data) {
        setIsExporting(false);
        return;
      }

      const { studentMap, rollNumbers, dailyLogs, daysInMonth, workingDaysCount, totalBoys, totalGirls } = data;
      const docPdf = new jsPDF("landscape", "mm", "a4");
      docPdf.setFontSize(16);
      docPdf.setTextColor(30, 41, 59);
      docPdf.text("G.E.S. Education Society", 8, 12);

      docPdf.setFontSize(11);
      const [yearStr, monthStr] = filterMonth.split("-");
      const monthName = new Date(parseInt(yearStr), parseInt(monthStr) - 1).toLocaleString("default", { month: "long", year: "numeric" });
      docPdf.text(`Official Monthly Attendance Register: ${monthName} (${academicYear})`, 8, 18);

      docPdf.setFontSize(9);
      docPdf.setTextColor(100, 116, 139);
      docPdf.text(`Class: ${filterClass}   |   Total Working Days: ${workingDaysCount}`, 8, 24);

      const headers = ["GR No.", "Roll", "Student's Surname, Name & Father"];
      for (let i = 1; i <= daysInMonth; i++) headers.push(i.toString());
      headers.push("Total", "DOB", "Age", "Remarks");

      const bodyRows = [];
      const dailyBoysP = Array(daysInMonth + 1).fill(0);
      const dailyGirlsP = Array(daysInMonth + 1).fill(0);
      let monthBoysP = 0;
      let monthGirlsP = 0;

      rollNumbers.forEach((roll) => {
        const s = studentMap[roll];
        const row = [s.grNo, roll.toString(), s.name];
        let presentCount = 0;

        for (let i = 1; i <= daysInMonth; i++) {
          if (dailyLogs[i]) {
            const isP = dailyLogs[i].includes(roll);
            row.push(isP ? "P" : "A");
            if (isP) {
              presentCount++;
              if (s.isGirl) {
                dailyGirlsP[i]++;
                monthGirlsP++;
              } else {
                dailyBoysP[i]++;
                monthBoysP++;
              }
            }
          } else {
            row.push("");
          }
        }

        row.push(presentCount.toString());
        row.push(s.dob || "");
        row.push(getAge(s.dob));
        row.push(presentCount / workingDaysCount < 0.75 ? "Defaulter" : "");
        bodyRows.push(row);
      });

      const footRows = [];
      const createTallyRow = (label, dataArray, isPresentCheck, totalGroup) => {
        const row = ["", "", label];
        for (let i = 1; i <= daysInMonth; i++) {
          if (dailyLogs[i]) {
            const count = isPresentCheck ? dataArray[i] : totalGroup - dataArray[i];
            row.push(count.toString());
          } else {
            row.push("");
          }
        }
        row.push("", "", "", "");
        return row;
      };

      footRows.push(createTallyRow("Boys Present", dailyBoysP, true, totalBoys));
      footRows.push(createTallyRow("Boys Absent", dailyBoysP, false, totalBoys));
      footRows.push(createTallyRow("Girls Present", dailyGirlsP, true, totalGirls));
      footRows.push(createTallyRow("Girls Absent", dailyGirlsP, false, totalGirls));

      const columnStylesConfig = {
        0: { halign: "center", cellWidth: 12 },
        1: { halign: "center", cellWidth: 8 },
        2: { cellWidth: 42 },
        [3 + daysInMonth]: { halign: "center", cellWidth: 10 },
        [3 + daysInMonth + 1]: { halign: "center", cellWidth: 17 },
        [3 + daysInMonth + 2]: { halign: "center", cellWidth: 8 },
        [3 + daysInMonth + 3]: { halign: "center", cellWidth: 16 }
      };

      for (let i = 3; i < 3 + daysInMonth; i++) {
        columnStylesConfig[i] = { halign: "center", cellWidth: 5.38 };
      }

      autoTable(docPdf, {
        head: [headers],
        body: bodyRows,
        foot: footRows,
        startY: 28,
        margin: { left: 8, right: 8, top: 10, bottom: 10 },
        theme: "grid",
        styles: { fontSize: 6, cellPadding: { top: 1.2, bottom: 1.2, left: 0.2, right: 0.2 }, lineColor: [200, 200, 200], lineWidth: 0.1, overflow: "visible" },
        headStyles: { fillColor: [241, 245, 249], textColor: [30, 41, 59], fontStyle: "bold", halign: "center", fontSize: 6, cellPadding: { top: 1.5, bottom: 1.5, left: 0.2, right: 0.2 } },
        footStyles: { fillColor: [248, 250, 252], textColor: [30, 41, 59], fontStyle: "bold", fontSize: 6, cellPadding: { top: 1.5, bottom: 1.5, left: 0.2, right: 0.2 } },
        columnStyles: columnStylesConfig,
        didParseCell: function (cellData) {
          if (cellData.column.index >= 3 && cellData.column.index < 3 + daysInMonth) {
            cellData.cell.styles.halign = "center";
            const dayNum = cellData.column.index - 2;
            if ((cellData.section === "body" || cellData.section === "foot") && !dailyLogs[dayNum]) {
              cellData.cell.styles.fillColor = [235, 235, 235];
            }
            if (cellData.section === "body" && cellData.cell.raw === "P") cellData.cell.styles.textColor = [16, 185, 129];
            if (cellData.section === "body" && cellData.cell.raw === "A") cellData.cell.styles.textColor = [225, 29, 72];
          }
          if (cellData.section === "body" && cellData.column.index === 3 + daysInMonth + 3 && cellData.cell.raw === "Defaulter") {
            cellData.cell.styles.textColor = [225, 29, 72];
            cellData.cell.styles.fontStyle = "bold";
          }
        }
      });

      const finalY = docPdf.lastAutoTable.finalY + 8;
      docPdf.setFontSize(9);
      docPdf.setTextColor(30, 41, 59);
      docPdf.setFont(undefined, "bold");
      docPdf.text("Monthly Summary Tally", 8, finalY);

      docPdf.setFont(undefined, "normal");
      const avgBoys = workingDaysCount > 0 ? (monthBoysP / workingDaysCount).toFixed(1) : 0;
      const avgGirls = workingDaysCount > 0 ? (monthGirlsP / workingDaysCount).toFixed(1) : 0;

      docPdf.text(`Total Working Days: ${workingDaysCount}`, 8, finalY + 6);
      docPdf.text(`Total Boys Present in Month: ${monthBoysP}`, 8, finalY + 11);
      docPdf.text(`Total Girls Present in Month: ${monthGirlsP}`, 8, finalY + 16);
      docPdf.text(`Average Boys Present/Day: ${avgBoys}`, 75, finalY + 11);
      docPdf.text(`Average Girls Present/Day: ${avgGirls}`, 75, finalY + 16);

      docPdf.save(`GES_Register_${filterClass}_${filterMonth}.pdf`);
      pushToast("Success", "Official PDF register exported.", "success");
    } catch (err) {
      console.error("PDF Error:", err);
      pushToast("Export Failed", "Error generating the PDF register.", "error");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in pb-12">
      <PageHeader
        title="Central Faculty Oversight"
        subtitle="Monitor staff duty attendance, load-balanced proxy substitutions, daily logs, and campus class attendance."
        badge={<StatusBadge tone="indigo" dot>Session {academicYear}</StatusBadge>}
      />

      {/* Section Switcher */}
      <div className="bg-slate-100 dark:bg-slate-950 p-1 rounded-lg border border-slate-200/80 dark:border-slate-800 flex gap-1 overflow-x-auto scroll-thin no-print">
        {[
          { id: "attendance", label: `Staff Attendance (${teachers.length})`, icon: UserSquare2 },
          { id: "proxies", label: `Proxy Substitutions (${proxyAssignments.length})`, icon: ArrowRightLeft },
          { id: "logs", label: "Teacher Logs", icon: BookOpenCheck },
          { id: "student_attendance", label: `Student Attendance (${CLASSES.length})`, icon: GraduationCap },
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`h-9 px-3.5 rounded-md text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 ${
                active
                  ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs ring-1 ring-slate-200/70 dark:ring-slate-700"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              <Icon size={15} /> {t.label}
            </button>
          );
        })}
      </div>

      {/* 1. STAFF ATTENDANCE TAB */}
      {activeTab === "attendance" && (
        <div className="space-y-5 animate-in fade-in">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 no-print">
            <StatCard label="Total Faculty" value={attendanceMetrics.total} icon={Users} tone="indigo" />
            <StatCard label="Present (On Time)" value={attendanceMetrics.present} icon={CheckCircle2} tone="emerald" meta="Punched ≤ 7:30 AM" />
            <StatCard label="Late Sign-ins" value={attendanceMetrics.late} icon={Clock} tone="amber" meta="7:31 AM – 8:30 AM" />
            <StatCard label="Absent / Unpunched" value={attendanceMetrics.absent} icon={XCircle} tone="rose" meta="Linked to Proxy Engine" />
          </div>

          {/* Filter & Export Controls */}
          <div className="surface-card p-4 flex flex-col lg:flex-row gap-3 no-print items-stretch lg:items-center">
            <div className="relative flex-1">
              <UserSquare2 size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <select
                aria-label="Filter by teacher"
                value={filterTeacher}
                onChange={(e) => setFilterTeacher(e.target.value)}
                className="control-input pl-9 pr-8 appearance-none cursor-pointer h-9 text-xs"
              >
                <option value="All">All Faculty Members ({teachers.length})</option>
                {teachers.map((t) => <option key={t.uid} value={t.uid}>{t.name}</option>)}
              </select>
              <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            </div>

            <div className="flex gap-2">
              <input
                type="date"
                aria-label="Attendance date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                className="control-input h-9 text-xs w-40"
              />
              <button type="button" onClick={() => setFilterDate(todayStr)} className="btn-secondary h-9 px-3 text-xs shrink-0">
                Today
              </button>
            </div>

            <div className="relative sm:w-44">
              <Filter size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="control-input pl-8 pr-8 appearance-none cursor-pointer h-9 text-xs"
              >
                <option value="All">All Statuses</option>
                <option value="Present">Present (On Time)</option>
                <option value="Late">Late Sign-ins</option>
                <option value="Absent">Absent / Unpunched</option>
              </select>
              <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            </div>

            <div className="flex flex-wrap gap-2 shrink-0">
              <button type="button" onClick={() => exportStaffMonthlyReport("pdf")} disabled={exportingStaff} className="btn-primary h-9 px-3 text-xs">
                <FileText size={14} /> Payroll PDF
              </button>
              <button
                type="button"
                onClick={() => exportStaffMonthlyReport("excel")}
                disabled={exportingStaff}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs shadow-2xs transition-colors"
              >
                <FileSpreadsheet size={14} /> Excel
              </button>
              <button type="button" onClick={() => window.print()} className="btn-secondary h-9 px-3 text-xs">
                <Printer size={14} /> Print
              </button>
            </div>
          </div>

          {/* Staff Attendance Table */}
          <div className="surface-card overflow-hidden print-section">
            <div className="hidden print:block p-6 border-b border-slate-800 text-center">
              <h1 className="text-2xl font-bold text-slate-900">G.E.S. Education Society</h1>
              <h2 className="text-base font-semibold text-slate-700">Staff Daily Duty Attendance ({academicYear})</h2>
              <p className="text-xs text-slate-500 mt-1">Date: {formatDate(filterDate || todayStr)}</p>
            </div>

            <div className="overflow-auto max-h-[65vh] scroll-thin">
              <table className="w-full text-left border-separate border-spacing-0 whitespace-nowrap">
                <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-950">
                  <tr className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    <th className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800">Staff Member</th>
                    <th className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800">Role / Class</th>
                    <th className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800">Check-In</th>
                    <th className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800">Check-Out</th>
                    <th className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800 text-right">Status &amp; Failsafe</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                  {reconciledAttendance.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-8">
                        <EmptyState compact icon={Users} title="No faculty records" description="No faculty records match the selected filter." />
                      </td>
                    </tr>
                  ) : (
                    reconciledAttendance.map((row) => {
                      const isPresent = row.status === "Present";
                      const isLate = row.status === "Late";

                      return (
                        <tr key={row.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">{row.teacherName}</td>
                          <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                            {row.classAssigned === "None" ? "Roaming Teacher" : `Homeroom ${row.classAssigned}`}
                          </td>

                          <td className="px-4 py-3 text-xs tabular-nums">
                            {row.timePunched !== "—" ? (
                              <div className="inline-flex items-center gap-1.5">
                                <StatusBadge tone={row.adminAdjusted ? "violet" : "slate"}>
                                  {row.timePunched}
                                  {row.adminAdjusted && " (Adj)"}
                                </StatusBadge>
                                {row.adminAdjusted && row.adjustmentReason && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSelectedReason({
                                        teacher: row.teacherName,
                                        date: row.dateStr,
                                        time: `Adjusted to ${row.timePunched}`,
                                        reason: `Admin Adjustment Note: ${row.adjustmentReason}`
                                      })
                                    }
                                    className="p-1 text-violet-600 dark:text-violet-400 hover:bg-violet-50 dark:hover:bg-violet-950/40 rounded"
                                    title="View Admin Correction Note"
                                  >
                                    <Wrench size={13} />
                                  </button>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>

                          <td className="px-4 py-3 text-xs tabular-nums">
                            {row.checkOutTime !== "—" ? (
                              <div className="inline-flex items-center gap-1.5">
                                <StatusBadge tone={row.isEarlyDeparture ? "amber" : "indigo"} icon={LogOut}>
                                  {row.checkOutTime}{row.isEarlyDeparture ? " (Early)" : ""}
                                </StatusBadge>
                                {row.earlyDepartureReason && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSelectedReason({
                                        teacher: row.teacherName,
                                        date: row.dateStr,
                                        time: `Signed out at ${row.checkOutTime}`,
                                        reason: `Early Departure Reason: ${row.earlyDepartureReason}`
                                      })
                                    }
                                    className="p-1 text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 rounded"
                                    title="View early departure note"
                                  >
                                    <MessageSquare size={13} />
                                  </button>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400 dark:text-slate-500">
                                {isPresent || isLate ? "On Duty" : "—"}
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-2 justify-end">
                              {isPresent ? (
                                <StatusBadge tone="emerald" dot>Present</StatusBadge>
                              ) : isLate ? (
                                <StatusBadge tone="amber" dot>Late Sign-In</StatusBadge>
                              ) : row.status === "Pending" ? (
                                <StatusBadge tone="slate" dot>Awaiting Punch</StatusBadge>
                              ) : (
                                <StatusBadge tone="rose" dot>{row.isUnpunched ? "Auto Absent" : "Absent"}</StatusBadge>
                              )}

                              {row.reason && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedReason({
                                      teacher: row.teacherName,
                                      date: row.dateStr,
                                      time: row.timePunched,
                                      reason: row.reason
                                    })
                                  }
                                  className="h-8 px-2.5 rounded-lg bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200/70 dark:border-rose-500/30 text-xs font-medium inline-flex items-center gap-1"
                                  title="View leave note"
                                >
                                  <FileText size={12} /> Note
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handleOpenOverrideModal(row)}
                                className="btn-secondary h-8 px-2.5 text-xs no-print"
                                title="Adjust punch time"
                              >
                                <Edit2 size={12} /> Manage Time
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 2. PROXY SUBSTITUTIONS TAB */}
      {activeTab === "proxies" && (
        <div className="space-y-5 animate-in fade-in">
          <div className="surface-card p-5 flex flex-col lg:flex-row justify-between lg:items-center gap-4 no-print">
            <div className="space-y-1 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge tone="indigo">Load-Balanced Engine</StatusBadge>
                <StatusBadge tone="emerald" dot>Push Alerts Active</StatusBadge>
              </div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Automatic Proxy Marking ({dailyScheduleAndLoads.dayName})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Detects absent teachers and assigns free faculty with the lowest daily lecture load. Locked substitutions remain deterministic.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <input
                type="date"
                aria-label="Proxy target date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                className="control-input h-9 w-40 text-xs"
              />
              <button
                type="button"
                onClick={() => handleAdminSyncProxies(false)}
                disabled={syncingProxies}
                className="btn-primary h-9 px-4 text-xs whitespace-nowrap"
              >
                <RefreshCw size={14} className={syncingProxies ? "animate-spin" : ""} />
                {syncingProxies ? "Calculating..." : "Sync & Push Proxies"}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 no-print">
            <StatCard label="Absent Faculty" value={attendanceMetrics.absent} icon={XCircle} tone="rose" meta="From Staff Attendance" />
            <StatCard
              label="Proxies Assigned"
              value={proxyAssignments.filter((p) => p.status === "Assigned").length}
              icon={CheckCircle2}
              tone="emerald"
              meta="Locked & notified"
            />
            <StatCard
              label="Present Staff Pool"
              value={attendanceMetrics.present + attendanceMetrics.late}
              icon={Users}
              tone="indigo"
              meta="Eligible substitutes"
            />
            <StatCard
              label="Needs Assignment"
              value={proxyAssignments.filter((p) => p.status !== "Assigned").length}
              icon={AlertTriangle}
              tone="amber"
              meta="Manual review"
            />
          </div>

          {/* Faculty Daily Load Balance */}
          <div className="surface-card p-5 space-y-4 no-print">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2 border-b border-slate-200/80 dark:border-slate-800 pb-3.5">
              <div>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Layers size={16} className="text-indigo-600 dark:text-indigo-400" /> Faculty Daily Lecture Load ({dailyScheduleAndLoads.dayName})
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Sorted by lowest total load first (Regular + Proxy = Total)
                </p>
              </div>
              <StatusBadge tone="slate">Regular + Proxy = Total</StatusBadge>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
              {dailyScheduleAndLoads.teacherLoads.map((tl) => {
                const isPresent = tl.status === "Present" || tl.status === "Late";
                const isAbsent = tl.status === "Absent";
                return (
                  <div
                    key={tl.uid}
                    className={`p-3 rounded-lg border flex flex-col justify-between gap-2 ${
                      isPresent
                        ? "bg-slate-50/70 dark:bg-slate-950/50 border-slate-200/80 dark:border-slate-800"
                        : isAbsent
                        ? "bg-rose-50/40 dark:bg-rose-950/20 border-rose-200/70 dark:border-rose-900/50 opacity-80"
                        : "bg-slate-50/30 dark:bg-slate-950/20 border-slate-200/50 dark:border-slate-800/60 opacity-70"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className={`w-2 h-2 rounded-full ${isPresent ? "bg-emerald-500" : isAbsent ? "bg-rose-500" : "bg-amber-400"}`} />
                        <span className="text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          {isPresent ? "Present" : isAbsent ? "Absent" : "Pending"}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate" title={tl.name}>
                        {tl.name}
                      </p>
                    </div>
                    <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-[11px] tabular-nums">
                      <span className="text-slate-500 dark:text-slate-400">
                        {tl.regularCount}R + {tl.proxyCount}P
                      </span>
                      <StatusBadge tone="indigo">{tl.totalLoad}</StatusBadge>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Proxy Schedule Table */}
          <div className="surface-card overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row justify-between sm:items-center gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <UserCheck size={17} className="text-indigo-600 dark:text-indigo-400" /> Assigned Proxy Substitutions
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {formatDate(filterDate || todayStr)} &bull; {dailyScheduleAndLoads.dayName}
                </p>
              </div>
              <button type="button" onClick={() => window.print()} className="btn-secondary h-9 px-3 text-xs w-fit no-print">
                <Printer size={14} /> Print Proxy Sheet
              </button>
            </div>

            {proxyAssignments.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={UserCheck}
                  title="No proxy substitutions required"
                  description={
                    attendanceMetrics.absent > 0
                      ? "Click 'Sync & Push Proxies' above to calculate substitutions for absent teachers."
                      : "No absent teachers with scheduled lectures for this date."
                  }
                />
              </div>
            ) : (
              <div className="overflow-auto max-h-[60vh] scroll-thin">
                <table className="w-full text-left border-separate border-spacing-0 whitespace-nowrap">
                  <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-950">
                    <tr className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                      <th className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800">Period</th>
                      <th className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800">Class &amp; Subject</th>
                      <th className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800">Absent Teacher</th>
                      <th className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800">Assigned Substitute</th>
                      <th className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800">Priority Reason</th>
                      <th className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800 text-right no-print">Override</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                    {proxyAssignments.map((prox) => {
                      const isAssigned = prox.status === "Assigned" && prox.proxyTeacherUid;
                      return (
                        <tr key={prox.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="px-4 py-3">
                            <StatusBadge tone="indigo">{prox.periodLabel || `Period ${prox.periodNumber}`}</StatusBadge>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900 dark:text-slate-100 text-sm">{prox.className}</div>
                            <div className="text-xs text-indigo-600 dark:text-indigo-400">{prox.subject}</div>
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge tone="rose" icon={XCircle}>{prox.absentTeacherName}</StatusBadge>
                          </td>
                          <td className="px-4 py-3">
                            {isAssigned ? (
                              <div className="flex items-center gap-1.5">
                                <StatusBadge tone="emerald" icon={CheckCircle2}>{prox.proxyTeacherName}</StatusBadge>
                                {!prox.autoGenerated && <StatusBadge tone="violet">Edited</StatusBadge>}
                              </div>
                            ) : (
                              <StatusBadge tone="amber" icon={AlertTriangle}>Unassigned</StatusBadge>
                            )}
                          </td>
                          <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                            {prox.matchReason || "Calculated by lowest daily load"}
                          </td>
                          <td className="px-4 py-3 text-right no-print">
                            <button type="button" onClick={() => handleOpenProxyEditModal(prox)} className="btn-secondary h-8 px-2.5 text-xs">
                              <Edit2 size={12} /> Reassign
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. DAILY LESSON LOGS TAB */}
      {activeTab === "logs" && (
        <div className="space-y-5 animate-in fade-in">
          <div className="surface-card p-4 flex flex-col md:flex-row gap-3 no-print">
            <div className="relative flex-1">
              <UserSquare2 size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <select
                aria-label="Filter logs by teacher"
                value={filterTeacher}
                onChange={(e) => setFilterTeacher(e.target.value)}
                className="control-input pl-9 pr-8 appearance-none cursor-pointer h-9 text-xs"
              >
                <option value="All">All Faculty Members ({teachers.length})</option>
                {teachers.map((t) => <option key={t.uid} value={t.uid}>{t.name}</option>)}
              </select>
              <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            </div>

            <div className="relative flex-1">
              <Filter size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <select
                aria-label="Filter logs by class"
                value={filterClass}
                onChange={(e) => setFilterClass(e.target.value)}
                className="control-input pl-8 pr-8 appearance-none cursor-pointer h-9 text-xs"
              >
                <option value="All">All Classes</option>
                {CLASSES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            </div>

            <div className="flex gap-2 flex-1">
              <input
                type="date"
                aria-label="Filter logs by date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                className="control-input h-9 text-xs flex-1"
              />
              {filterDate && (
                <button type="button" onClick={() => setFilterDate("")} className="btn-secondary h-9 px-3 text-xs text-rose-600 dark:text-rose-400">
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className="surface-card p-5 no-print">
            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <SkeletonCard lines={3} />
                <SkeletonCard lines={3} />
              </div>
            ) : filteredLogs.length === 0 ? (
              <EmptyState icon={BookOpenCheck} title="No logs found" description="No daily progress logs match your current filter settings." />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredLogs.map((log) => (
                  <div
                    key={log.id}
                    onClick={() => setSelectedLog(log)}
                    className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 hover:border-indigo-300 dark:hover:border-indigo-700 hover:bg-white dark:hover:bg-slate-900 transition-colors cursor-pointer flex flex-col gap-3 group"
                  >
                    <div className="flex justify-between items-start gap-3">
                      <div className="min-w-0">
                        <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 truncate">
                          {log.subject}
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          {log.targetClass} &bull; {renderDivision(log.division)} &bull; {formatDate(log.dateStr || log.logDate)}
                        </p>
                      </div>
                      <StatusBadge tone="slate">{log.teacherName}</StatusBadge>
                    </div>

                    <div className="surface-subtle p-3">
                      <p className="text-[11px] font-medium uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                        <BookMarked size={12} /> Lesson / Chapter
                      </p>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 mt-0.5 line-clamp-1">
                        {log.chapterName || log.progress || "—"}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {log.methodology && <StatusBadge tone="slate">{log.methodology}</StatusBadge>}
                      {log.learningAids && <StatusBadge tone="sky" icon={Check}>Aids</StatusBadge>}
                      {log.homeworkAssigned ? (
                        <StatusBadge tone="amber" icon={Check}>HW Assigned</StatusBadge>
                      ) : (
                        <StatusBadge tone="slate" icon={Minus}>No HW</StatusBadge>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. STUDENT ATTENDANCE TAB */}
      {activeTab === "student_attendance" && (
        <div className="space-y-5 animate-in fade-in">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 no-print">
            <StatCard
              label="Classes Logged"
              value={`${dailyOverallMetrics.submittedClasses} / ${dailyOverallMetrics.totalClasses}`}
              icon={CheckCircle2}
              tone="indigo"
              meta={`${dailyOverallMetrics.pendingClasses} pending sections`}
            />
            <StatCard
              label="Total Present"
              value={`${dailyOverallMetrics.totalPresent} / ${dailyOverallMetrics.totalEnrolled}`}
              icon={Users}
              tone="emerald"
              meta="Across submitted sections"
            />
            <StatCard
              label="Campus Rate"
              value={`${dailyOverallMetrics.averageRate}%`}
              icon={GraduationCap}
              tone={dailyOverallMetrics.averageRate >= 75 ? "emerald" : "amber"}
              meta="Overall turnout"
            />
            <StatCard
              label="Inspection Date"
              value={formatDate(filterDailyDate || todayStr)}
              icon={Clock}
              tone="amber"
              meta="Daily attendance monitor"
            />
          </div>

          <div className="surface-card p-4 flex flex-col xl:flex-row gap-3 no-print items-stretch xl:items-center justify-between">
            <div className="flex flex-wrap gap-2 items-center">
              <input
                type="date"
                aria-label="Inspection date"
                value={filterDailyDate}
                onChange={(e) => setFilterDailyDate(e.target.value)}
                className="control-input h-9 w-40 text-xs"
              />
              <button type="button" onClick={() => setFilterDailyDate(todayStr)} className="btn-secondary h-9 px-3 text-xs">
                Today
              </button>
              <div className="relative w-44">
                <select
                  aria-label="Filter sections by status"
                  value={dailyStatusFilter}
                  onChange={(e) => setDailyStatusFilter(e.target.value)}
                  className="control-input h-9 pr-8 appearance-none cursor-pointer text-xs"
                >
                  <option value="All">All Statuses ({CLASSES.length})</option>
                  <option value="submitted">Submitted Only</option>
                  <option value="pending">Pending Only</option>
                </select>
                <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              </div>
            </div>

            <div className="flex flex-wrap gap-2 items-center border-t xl:border-t-0 xl:border-l border-slate-200/80 dark:border-slate-800 pt-3 xl:pt-0 xl:pl-3">
              <div className="relative w-44">
                <select
                  aria-label="Class for monthly register"
                  value={filterClass}
                  onChange={(e) => setFilterClass(e.target.value)}
                  className="control-input h-9 pr-8 appearance-none cursor-pointer text-xs"
                >
                  <option value="All">Select Class...</option>
                  {CLASSES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              </div>

              <input
                type="month"
                aria-label="Month for register export"
                value={filterMonth}
                onChange={(e) => setFilterMonth(e.target.value)}
                className="control-input h-9 w-36 text-xs"
              />

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowGenerateMenu(!showGenerateMenu)}
                  disabled={isExporting}
                  className="btn-primary h-9 px-3.5 text-xs"
                >
                  {isExporting ? "Processing..." : <>Export Monthly <ChevronDown size={13} /></>}
                </button>
                {showGenerateMenu && (
                  <div className="absolute top-full right-0 mt-1.5 w-44 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg p-1.5 z-50">
                    <button type="button" onClick={exportPDF} className="w-full flex items-center gap-2 px-3 py-2 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 rounded-lg font-medium text-xs text-left">
                      <FileText size={14} /> PDF Register
                    </button>
                    <button type="button" onClick={exportExcel} className="w-full flex items-center gap-2 px-3 py-2 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 rounded-lg font-medium text-xs text-left">
                      <FileSpreadsheet size={14} /> Excel Export
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="surface-card p-5 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-200/80 dark:border-slate-800 pb-3.5">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">Daily Class Attendance Roster</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Ordered Nursery to Class 10 &bull; {formatDate(filterDailyDate || todayStr)}
                </p>
              </div>
              <StatusBadge tone="indigo">{dailyClassesAttendance.length} Sections</StatusBadge>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {dailyClassesAttendance.map((item) => (
                <div
                  key={item.className}
                  onClick={() => setSelectedClassDetail(item)}
                  className={`p-4 rounded-xl border transition-colors flex flex-col justify-between gap-3 cursor-pointer group ${
                    item.isSubmitted
                      ? "bg-slate-50/50 dark:bg-slate-950/40 border-slate-200/80 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700"
                      : "bg-rose-50/30 dark:bg-rose-950/15 border-rose-200/70 dark:border-rose-900/40 hover:border-rose-300"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <StatusBadge tone="indigo">{item.className}</StatusBadge>
                      <div className="flex items-center gap-1.5">
                        {item.isSubmitted && item.isProxy && <StatusBadge tone="amber">Proxy</StatusBadge>}
                        {item.isSubmitted ? (
                          <StatusBadge tone="emerald" dot>Submitted</StatusBadge>
                        ) : (
                          <StatusBadge tone="rose" dot>Pending</StatusBadge>
                        )}
                      </div>
                    </div>

                    {item.isSubmitted ? (
                      <div className="space-y-2">
                        <div className="flex items-baseline justify-between">
                          <p className="text-xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                            {item.presentCount} <span className="text-xs font-normal text-slate-500">/ {item.enrolledCount}</span>
                          </p>
                          <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 tabular-nums">
                            {item.percentage}% Present
                          </span>
                        </div>
                        <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                          <div className="bg-indigo-600 dark:bg-indigo-400 h-full rounded-full" style={{ width: `${item.percentage}%` }} />
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          Marked by: <span className="font-medium text-slate-700 dark:text-slate-300">{item.teacherName}</span> &bull; {item.submissionTime}
                        </p>
                      </div>
                    ) : (
                      <div className="py-3 text-center">
                        <p className="text-xs font-medium text-rose-700 dark:text-rose-300">Attendance Not Logged</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          {item.enrolledCount} students waiting
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="pt-2.5 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-xs font-medium text-slate-500 group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                    <span>{item.isSubmitted ? "View Student Roster" : "Class Details"}</span>
                    <ArrowUpRight size={14} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADMIN MANUAL PROXY EDIT */}
      <ModalShell
        open={Boolean(editingProxySlot)}
        onClose={() => setEditingProxySlot(null)}
        maxWidth="lg"
        title={editingProxySlot ? `${editingProxySlot.className} — ${editingProxySlot.subject}` : "Reassign Proxy"}
        description={
          editingProxySlot
            ? `${editingProxySlot.periodLabel} • Covering for ${editingProxySlot.absentTeacherName}`
            : ""
        }
        icon={
          <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <ArrowRightLeft size={17} />
          </div>
        }
        footer={
          <>
            <button type="button" onClick={() => setEditingProxySlot(null)} className="btn-secondary h-9 px-4 text-xs">
              Cancel
            </button>
            <button
              form={`${baseId}-proxy-form`}
              type="submit"
              disabled={savingProxySwap || !selectedSubstituteUid}
              className="btn-primary h-9 px-4 text-xs"
            >
              {savingProxySwap ? "Assigning..." : "Assign Proxy & Notify"}
            </button>
          </>
        }
      >
        {editingProxySlot && (
          <form id={`${baseId}-proxy-form`} onSubmit={handleSaveManualProxy} className="space-y-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Candidates are ranked deterministically by lowest total daily lecture load and free period status.
            </p>

            {modalRankedCandidates.length === 0 ? (
              <div className="p-4 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-2.5">
                <p className="text-xs font-medium text-amber-900 dark:text-amber-200">
                  No present teachers are free during Period {editingProxySlot.periodNumber}. Pick a faculty member manually:
                </p>
                <select
                  aria-label="Fallback substitute teacher"
                  value={selectedSubstituteUid}
                  onChange={(e) => setSelectedSubstituteUid(e.target.value)}
                  className="control-input text-xs"
                >
                  <option value="">Select Teacher...</option>
                  {teachers
                    .filter((t) => t.uid !== editingProxySlot.absentTeacherUid)
                    .map((t) => (
                      <option key={t.uid} value={t.uid}>
                        {t.name} ({t.classAssigned === "None" ? "Roaming" : t.classAssigned})
                      </option>
                    ))}
                </select>
              </div>
            ) : (
              <div className="space-y-2">
                {modalRankedCandidates.map((cand, idx) => {
                  const isSelected = selectedSubstituteUid === cand.uid;
                  return (
                    <button
                      key={cand.uid}
                      type="button"
                      onClick={() => setSelectedSubstituteUid(cand.uid)}
                      className={`w-full text-left p-3.5 rounded-xl border transition-colors flex items-center justify-between gap-3 ${
                        isSelected
                          ? "border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40"
                          : "border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 hover:border-indigo-300"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {idx === 0 && <StatusBadge tone="emerald">#1 Best Match</StatusBadge>}
                          {cand.teachesExactSubject && <StatusBadge tone="indigo">Subject Specialist</StatusBadge>}
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {cand.name}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{cand.matchReason}</p>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <StatusBadge tone="indigo">{cand.totalLoadToday} Lecs</StatusBadge>
                        <span className="text-[11px] text-slate-400 block mt-1">
                          {cand.regularLecturesToday}R + {cand.proxiesAssignedToday}P
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </form>
        )}
      </ModalShell>

      {/* MODAL: FAILSAFE PUNCH OVERRIDE */}
      <ModalShell
        open={Boolean(editingPunch)}
        onClose={() => setEditingPunch(null)}
        maxWidth="md"
        title="Adjust Punch Timestamps"
        description={editingPunch ? `${editingPunch.teacherName} • ${formatDate(editingPunch.dateStr)}` : ""}
        icon={
          <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <Wrench size={17} />
          </div>
        }
        footer={
          <>
            <button type="button" onClick={() => setEditingPunch(null)} className="btn-secondary h-9 px-4 text-xs">
              Cancel
            </button>
            <button form={`${baseId}-override-form`} type="submit" disabled={savingOverride} className="btn-primary h-9 px-4 text-xs">
              {savingOverride ? "Saving..." : "Apply Correction"}
            </button>
          </>
        }
      >
        {editingPunch && (
          <form id={`${baseId}-override-form`} onSubmit={handleSavePunchOverride} className="space-y-4">
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label htmlFor={`${baseId}-ovr-in`} className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Actual Check-In Time
                </label>
                <span className="text-xs text-slate-400">Earlier: {editingPunch.timePunched}</span>
              </div>
              <input
                id={`${baseId}-ovr-in`}
                type="time"
                value={overrideCheckIn}
                onChange={(e) => handleCheckInChange(e.target.value)}
                className="control-input tabular-nums"
                required
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                <button type="button" onClick={() => handleCheckInChange("07:25")} className="btn-secondary h-7 px-2.5 text-xs">07:25 AM (On Time)</button>
                <button type="button" onClick={() => handleCheckInChange("07:35")} className="btn-secondary h-7 px-2.5 text-xs">07:35 AM (Late)</button>
                <button type="button" onClick={() => handleCheckInChange("07:45")} className="btn-secondary h-7 px-2.5 text-xs">07:45 AM (Late)</button>
              </div>
            </div>

            <div>
              <label htmlFor={`${baseId}-ovr-status`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Duty Status
              </label>
              <select
                id={`${baseId}-ovr-status`}
                value={overrideStatus}
                onChange={(e) => setOverrideStatus(e.target.value)}
                className="control-input"
              >
                <option value="Present">Present (On Time ≤ 7:30 AM)</option>
                <option value="Late">Late Sign-in (7:31 AM – 8:30 AM)</option>
                <option value="Absent">Absent / Leave</option>
              </select>
            </div>

            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label htmlFor={`${baseId}-ovr-out`} className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Check-Out Time (Optional)
                </label>
                <span className="text-xs text-slate-400">Current: {editingPunch.checkOutTime}</span>
              </div>
              <input
                id={`${baseId}-ovr-out`}
                type="time"
                value={overrideCheckOut}
                onChange={(e) => setOverrideCheckOut(e.target.value)}
                className="control-input tabular-nums"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                <button type="button" onClick={() => setOverrideCheckOut("12:00")} className="btn-secondary h-7 px-2.5 text-xs">12:00 PM (Friday)</button>
                <button type="button" onClick={() => setOverrideCheckOut("14:00")} className="btn-secondary h-7 px-2.5 text-xs">02:00 PM (Regular)</button>
                <button type="button" onClick={() => setOverrideCheckOut("")} className="btn-secondary h-7 px-2.5 text-xs text-rose-600 dark:text-rose-400">Clear Out</button>
              </div>
            </div>

            <div>
              <label htmlFor={`${baseId}-ovr-reason`} className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Administrative Note
              </label>
              <input
                id={`${baseId}-ovr-reason`}
                type="text"
                placeholder="e.g. Wi-Fi outage at main building; teacher arrived at 7:35 AM"
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                className="control-input"
                required
              />
            </div>
          </form>
        )}
      </ModalShell>

      {/* MODAL: CLASS STUDENT ATTENDANCE DRILL-DOWN */}
      <ModalShell
        open={Boolean(selectedClassDetail)}
        onClose={() => setSelectedClassDetail(null)}
        maxWidth="lg"
        title={
          selectedClassDetail
            ? selectedClassDetail.isSubmitted
              ? `${selectedClassDetail.className} — ${selectedClassDetail.presentCount}/${selectedClassDetail.enrolledCount} Present (${selectedClassDetail.percentage}%)`
              : `${selectedClassDetail.className} — Attendance Pending`
            : ""
        }
        description={
          selectedClassDetail
            ? `${formatDate(selectedClassDetail.date)} • Marked by: ${selectedClassDetail.teacherName}`
            : ""
        }
        footer={
          <button type="button" onClick={() => setSelectedClassDetail(null)} className="btn-secondary h-9 px-4 text-xs">
            Close View
          </button>
        }
      >
        {selectedClassDetail && (
          !selectedClassDetail.isSubmitted ? (
            <EmptyState
              compact
              icon={Clock}
              title="Attendance Not Submitted"
              description={`No attendance record has been logged for ${selectedClassDetail.className} on ${formatDate(selectedClassDetail.date)}.`}
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {Array.from({ length: selectedClassDetail.enrolledCount }, (_, i) => i + 1).map((roll) => {
                const isPresent = selectedClassDetail.presentStudents.includes(roll);
                const matchedStudent = selectedClassDetail.roster.find((s) => Number(s.rollNo) === roll);
                const studentName = matchedStudent?.name || `Student Roll ${roll}`;

                return (
                  <div
                    key={roll}
                    className={`p-3 rounded-lg border flex items-center justify-between gap-2 ${
                      isPresent
                        ? "bg-emerald-50/60 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-900/50"
                        : "bg-rose-50/60 dark:bg-rose-950/25 border-rose-200 dark:border-rose-900/50"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={`w-7 h-7 rounded-md flex items-center justify-center font-semibold text-xs text-white tabular-nums shrink-0 ${isPresent ? "bg-emerald-600" : "bg-rose-600"}`}>
                        {roll}
                      </span>
                      <span className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">{studentName}</span>
                    </div>
                    <StatusBadge tone={isPresent ? "emerald" : "rose"}>
                      {isPresent ? "Present" : "Absent"}
                    </StatusBadge>
                  </div>
                );
              })}
            </div>
          )
        )}
      </ModalShell>

      {/* MODAL: STAFF NOTE VIEWER */}
      <ModalShell
        open={Boolean(selectedReason)}
        onClose={() => setSelectedReason(null)}
        maxWidth="sm"
        title={selectedReason?.teacher || "Staff Note"}
        description={selectedReason ? `${formatDate(selectedReason.date)} • ${selectedReason.time}` : ""}
        icon={
          <div className="w-9 h-9 rounded-lg bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <MessageSquare size={17} />
          </div>
        }
        footer={
          <button type="button" onClick={() => setSelectedReason(null)} className="btn-secondary h-9 px-4 text-xs">
            Close Note
          </button>
        }
      >
        {selectedReason && (
          <div className="bg-rose-50/60 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/60 rounded-lg p-4">
            <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed italic">
              &ldquo;{selectedReason.reason}&rdquo;
            </p>
          </div>
        )}
      </ModalShell>

      {/* MODAL: READ LESSON LOG */}
      <ModalShell
        open={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        maxWidth="lg"
        title={selectedLog?.subject || "Lesson Log"}
        description={
          selectedLog
            ? `${selectedLog.period} • ${selectedLog.targetClass} (${renderDivision(selectedLog.division)}) • ${formatDate(selectedLog.logDate || selectedLog.dateStr)}`
            : ""
        }
        footer={
          <button type="button" onClick={() => setSelectedLog(null)} className="btn-secondary h-9 px-4 text-xs">
            Close View
          </button>
        }
      >
        {selectedLog && (
          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between surface-subtle p-3">
              <span className="text-xs text-slate-500 dark:text-slate-400">Logged by</span>
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">{selectedLog.teacherName}</span>
            </div>
            <DetailRow label="Lesson / Chapter" value={selectedLog.chapterName || selectedLog.progress} bold />
            <DetailRow label="Content Breakup" value={selectedLog.contentBreakup || "—"} />
            <DetailRow label="Classroom Activity" value={selectedLog.activity || "—"} />
            <DetailRow label="Methodology" value={selectedLog.methodology || "—"} />
            <DetailRow label="Learning Aids" value={selectedLog.learningAids || "—"} />
            <DetailRow label="Values Extracted" value={selectedLog.valuesExtracted || "—"} />
            <DetailRow label="Learning Outcomes" value={selectedLog.contentOutcomes || "—"} />
            <DetailRow label="Evaluation" value={selectedLog.evaluation || "—"} />
            <DetailRow
              label="Assignment / Homework"
              value={selectedLog.homeworkAssigned ? (selectedLog.assignment || "Assigned") : "No Homework"}
            />
          </div>
        )}
      </ModalShell>
    </div>
  );
}

function DetailRow({ label, value, bold = false }) {
  return (
    <div className="surface-subtle p-3.5">
      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">{label}</p>
      <p className={`mt-1 leading-relaxed ${bold ? "font-semibold text-indigo-700 dark:text-indigo-300" : "text-slate-800 dark:text-slate-100"}`}>
        {value}
      </p>
    </div>
  );
}
