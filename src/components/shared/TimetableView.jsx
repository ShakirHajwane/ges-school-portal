// C:\SchoolKEM\src\components\shared\TimetableView.jsx
import React, { useState, useEffect, useMemo, useId } from "react";
import {
  collection, doc, onSnapshot, setDoc, serverTimestamp, query, where
} from "firebase/firestore";
import {
  Calendar, CalendarDays, LayoutGrid, Edit2, Save, Printer,
  GraduationCap, ArrowRightLeft, ChevronDown, Coffee, X, Loader2,
  BookOpen, Languages, Calculator, FlaskConical, Landmark, Globe2,
  Cpu, Monitor, Palette, Trophy, Library, Compass, Layers, Sparkles, Filter
} from "lucide-react";
import { db } from "../../firebase";
import {
  DAYS_OF_WEEK,
  PERIOD_NUMBERS,
  TIMETABLE_CLASSES,
  DEFAULT_CLASS_TIMETABLES,
  getSubjectsForClass
} from "../../lib/timetableData";
import { useNotifications } from "../../contexts/NotificationContext";
import { isFreeSlot, getLocalDateStr, getDayNameFromDateStr, subjectsMatch } from "../../lib/proxyEngine";
import { StatCard, StatusBadge, SkeletonTable } from "../ui";

// Helper: Convert "Class 7" to Roman Numeral "VII"
function formatClassRoman(className) {
  if (!className) return "";
  const map = {
    "Class 1": "I", "Class 2": "II", "Class 3": "III", "Class 4": "IV",
    "Class 5": "V", "Class 6": "VI", "Class 7": "VII", "Class 8": "VIII",
    "Class 9": "IX", "Class 10": "X"
  };
  return map[className] || className;
}

// Helper: Normalize punctuation/spacing strictly for visual grouping & double-period detection
function normalizeSubjectKey(subject) {
  if (!subject || subject === "—") return "";
  return String(subject).toLowerCase().replace(/[^a-z0-9]/g, "");
}

// Curated academic subject families with distinct icons, short labels, and accessible light/dark palettes
function getSubjectMeta(rawSubject) {
  const name = String(rawSubject || "").trim();
  const key = name.toLowerCase();

  if (!name || name === "—") {
    return null;
  }

  // Mathematics
  if (key.includes("math")) {
    return {
      shortLabel: name,
      category: "Numeracy",
      icon: Calculator,
      card: "bg-blue-50/90 border-blue-200/90 border-l-blue-600 text-blue-950 dark:bg-blue-500/15 dark:border-blue-500/30 dark:border-l-blue-400 dark:text-blue-100",
      iconBox: "bg-blue-100/90 text-blue-700 dark:bg-blue-500/25 dark:text-blue-300",
      chipActive: "bg-blue-600 border-blue-600 text-white dark:bg-blue-500 dark:border-blue-400",
      chipIdle: "bg-blue-50/80 border-blue-200/90 text-blue-900 hover:bg-blue-100/90 dark:bg-blue-500/10 dark:border-blue-500/30 dark:text-blue-200 dark:hover:bg-blue-500/20",
      dot: "bg-blue-600 dark:bg-blue-400",
      topBar: "border-t-blue-600 dark:border-t-blue-400",
    };
  }

  // English
  if (key === "eng" || key.includes("english")) {
    return {
      shortLabel: key === "eng" ? "English" : name,
      category: "Core Lang.",
      icon: BookOpen,
      card: "bg-navy-50/95 border-navy-200/90 border-l-navy-600 text-navy-950 dark:bg-navy-500/20 dark:border-navy-400/35 dark:border-l-navy-300 dark:text-slate-100",
      iconBox: "bg-navy-100 text-navy-700 dark:bg-navy-400/25 dark:text-navy-200",
      chipActive: "bg-navy-700 border-navy-700 text-white dark:bg-navy-500 dark:border-navy-400",
      chipIdle: "bg-navy-50/90 border-navy-200/90 text-navy-900 hover:bg-navy-100 dark:bg-navy-500/15 dark:border-navy-400/30 dark:text-navy-200 dark:hover:bg-navy-500/25",
      dot: "bg-navy-600 dark:bg-navy-300",
      topBar: "border-t-navy-600 dark:border-t-navy-300",
    };
  }

  // Regional / Classical Languages
  if (key.includes("hindi") || key.includes("marathi") || key.includes("urdu")) {
    return {
      shortLabel: name,
      category: "Language",
      icon: Languages,
      card: "bg-teal-50/90 border-teal-200/90 border-l-teal-600 text-teal-950 dark:bg-teal-500/15 dark:border-teal-500/30 dark:border-l-teal-400 dark:text-teal-100",
      iconBox: "bg-teal-100/90 text-teal-700 dark:bg-teal-500/25 dark:text-teal-300",
      chipActive: "bg-teal-600 border-teal-600 text-white dark:bg-teal-500 dark:border-teal-400",
      chipIdle: "bg-teal-50/80 border-teal-200/90 text-teal-900 hover:bg-teal-100/90 dark:bg-teal-500/10 dark:border-teal-500/30 dark:text-teal-200 dark:hover:bg-teal-500/20",
      dot: "bg-teal-600 dark:bg-teal-400",
      topBar: "border-t-teal-600 dark:border-t-teal-400",
    };
  }

  // Science, Practicals & EVS
  if (key.includes("sci") || key.includes("e.v.s") || key.includes("evs")) {
    const isPractical = key.includes("pr");
    return {
      shortLabel: name.replace(/\s+I$/i, "-I").replace(/\s+II$/i, "-II").replace("E.V.S-II", "E.V.S.-II"),
      category: isPractical ? "Sci Lab" : key.includes("evs") || key.includes("e.v.s") ? "Env. Studies" : "Science",
      icon: FlaskConical,
      card: "bg-emerald-50/90 border-emerald-200/90 border-l-emerald-600 text-emerald-950 dark:bg-emerald-500/15 dark:border-emerald-500/30 dark:border-l-emerald-400 dark:text-emerald-100",
      iconBox: "bg-emerald-100/90 text-emerald-700 dark:bg-emerald-500/25 dark:text-emerald-300",
      chipActive: "bg-emerald-600 border-emerald-600 text-white dark:bg-emerald-500 dark:border-emerald-400",
      chipIdle: "bg-emerald-50/80 border-emerald-200/90 text-emerald-900 hover:bg-emerald-100/90 dark:bg-emerald-500/10 dark:border-emerald-500/30 dark:text-emerald-200 dark:hover:bg-emerald-500/20",
      dot: "bg-emerald-600 dark:bg-emerald-400",
      topBar: "border-t-emerald-600 dark:border-t-emerald-400",
    };
  }

  // Social Studies — History / Civics
  if (key.includes("history") || key.includes("civics")) {
    return {
      shortLabel: "History / Civics",
      category: "S.S.-I",
      icon: Landmark,
      card: "bg-amber-50/95 border-amber-200/90 border-l-amber-600 text-amber-950 dark:bg-amber-500/15 dark:border-amber-500/30 dark:border-l-amber-400 dark:text-amber-100",
      iconBox: "bg-amber-100 text-amber-800 dark:bg-amber-500/25 dark:text-amber-300",
      chipActive: "bg-amber-600 border-amber-600 text-white dark:bg-amber-500 dark:border-amber-400",
      chipIdle: "bg-amber-50/80 border-amber-200/90 text-amber-900 hover:bg-amber-100/90 dark:bg-amber-500/10 dark:border-amber-500/30 dark:text-amber-200 dark:hover:bg-amber-500/20",
      dot: "bg-amber-600 dark:bg-amber-400",
      topBar: "border-t-amber-600 dark:border-t-amber-400",
    };
  }

  // Social Studies — Geography
  if (key.includes("geo")) {
    return {
      shortLabel: "Geography",
      category: "S.S.-II",
      icon: Globe2,
      card: "bg-amber-50/90 border-amber-200/90 border-l-amber-500 text-amber-950 dark:bg-amber-500/15 dark:border-amber-500/30 dark:border-l-amber-300 dark:text-amber-100",
      iconBox: "bg-amber-100 text-amber-800 dark:bg-amber-500/25 dark:text-amber-300",
      chipActive: "bg-amber-600 border-amber-600 text-white dark:bg-amber-500 dark:border-amber-400",
      chipIdle: "bg-amber-50/80 border-amber-200/90 text-amber-900 hover:bg-amber-100/90 dark:bg-amber-500/10 dark:border-amber-500/30 dark:text-amber-200 dark:hover:bg-amber-500/20",
      dot: "bg-amber-500 dark:bg-amber-300",
      topBar: "border-t-amber-500 dark:border-t-amber-300",
    };
  }

  // Robotics & I.T.
  if (key.includes("robot") || key === "i.t." || key.includes("computer")) {
    const isRobotics = key.includes("robot");
    return {
      shortLabel: name,
      category: isRobotics ? "STEM Lab" : "Computing",
      icon: isRobotics ? Cpu : Monitor,
      card: "bg-violet-50/90 border-violet-200/90 border-l-violet-600 text-violet-950 dark:bg-violet-500/15 dark:border-violet-500/30 dark:border-l-violet-400 dark:text-violet-100",
      iconBox: "bg-violet-100/90 text-violet-700 dark:bg-violet-500/25 dark:text-violet-300",
      chipActive: "bg-violet-600 border-violet-600 text-white dark:bg-violet-500 dark:border-violet-400",
      chipIdle: "bg-violet-50/80 border-violet-200/90 text-violet-900 hover:bg-violet-100/90 dark:bg-violet-500/10 dark:border-violet-500/30 dark:text-violet-200 dark:hover:bg-violet-500/20",
      dot: "bg-violet-600 dark:bg-violet-400",
      topBar: "border-t-violet-600 dark:border-t-violet-400",
    };
  }

  // Creative Arts
  if (key.includes("art")) {
    return {
      shortLabel: name,
      category: "Arts",
      icon: Palette,
      card: "bg-rose-50/90 border-rose-200/90 border-l-rose-500 text-rose-950 dark:bg-rose-500/15 dark:border-rose-500/30 dark:border-l-rose-400 dark:text-rose-100",
      iconBox: "bg-rose-100/90 text-rose-700 dark:bg-rose-500/25 dark:text-rose-300",
      chipActive: "bg-rose-600 border-rose-600 text-white dark:bg-rose-500 dark:border-rose-400",
      chipIdle: "bg-rose-50/80 border-rose-200/90 text-rose-900 hover:bg-rose-100/90 dark:bg-rose-500/10 dark:border-rose-500/30 dark:text-rose-200 dark:hover:bg-rose-500/20",
      dot: "bg-rose-500 dark:bg-rose-400",
      topBar: "border-t-rose-500 dark:border-t-rose-400",
    };
  }

  // Physical Education / Drill
  if (key === "p.e." || key.includes("m.p.")) {
    return {
      shortLabel: name,
      category: "Wellness",
      icon: Trophy,
      card: "bg-orange-50/90 border-orange-200/90 border-l-orange-500 text-orange-950 dark:bg-orange-500/15 dark:border-orange-500/30 dark:border-l-orange-400 dark:text-orange-100",
      iconBox: "bg-orange-100/90 text-orange-700 dark:bg-orange-500/25 dark:text-orange-300",
      chipActive: "bg-orange-600 border-orange-600 text-white dark:bg-orange-500 dark:border-orange-400",
      chipIdle: "bg-orange-50/80 border-orange-200/90 text-orange-900 hover:bg-orange-100/90 dark:bg-orange-500/10 dark:border-orange-500/30 dark:text-orange-200 dark:hover:bg-orange-500/20",
      dot: "bg-orange-500 dark:bg-orange-400",
      topBar: "border-t-orange-500 dark:border-t-orange-400",
    };
  }

  // Library
  if (key.includes("library")) {
    return {
      shortLabel: name,
      category: "Reading",
      icon: Library,
      card: "bg-sky-50/90 border-sky-200/90 border-l-sky-600 text-sky-950 dark:bg-sky-500/15 dark:border-sky-500/30 dark:border-l-sky-400 dark:text-sky-100",
      iconBox: "bg-sky-100/90 text-sky-700 dark:bg-sky-500/25 dark:text-sky-300",
      chipActive: "bg-sky-600 border-sky-600 text-white dark:bg-sky-500 dark:border-sky-400",
      chipIdle: "bg-sky-50/80 border-sky-200/90 text-sky-900 hover:bg-sky-100/90 dark:bg-sky-500/10 dark:border-sky-500/30 dark:text-sky-200 dark:hover:bg-sky-500/20",
      dot: "bg-sky-600 dark:bg-sky-400",
      topBar: "border-t-sky-600 dark:border-t-sky-400",
    };
  }

  // Islamic Studies & Value Education
  if (key.includes("islamic") || key === "v.e.") {
    return {
      shortLabel: key === "v.e." ? "Value Ed." : name,
      category: "Values",
      icon: Compass,
      card: "bg-gold-50/95 border-gold-200/90 border-l-gold-600 text-gold-950 dark:bg-gold-500/15 dark:border-gold-500/30 dark:border-l-gold-400 dark:text-gold-100",
      iconBox: "bg-gold-100 text-gold-800 dark:bg-gold-500/25 dark:text-gold-300",
      chipActive: "bg-gold-600 border-gold-600 text-white dark:bg-gold-400 dark:border-gold-300 dark:text-navy-950",
      chipIdle: "bg-gold-50/90 border-gold-200/90 text-gold-900 hover:bg-gold-100/90 dark:bg-gold-500/10 dark:border-gold-500/30 dark:text-gold-200 dark:hover:bg-gold-500/20",
      dot: "bg-gold-600 dark:bg-gold-400",
      topBar: "border-t-gold-600 dark:border-t-gold-400",
    };
  }

  // Default fallback
  return {
    shortLabel: name,
    category: "Subject",
    icon: GraduationCap,
    card: "bg-slate-100/90 border-slate-300/80 border-l-slate-600 text-slate-900 dark:bg-slate-800/80 dark:border-slate-700 dark:border-l-slate-400 dark:text-slate-100",
    iconBox: "bg-slate-200/80 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
    chipActive: "bg-slate-700 border-slate-700 text-white dark:bg-slate-500 dark:border-slate-400",
    chipIdle: "bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200/80 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200",
    dot: "bg-slate-600 dark:bg-slate-400",
    topBar: "border-t-slate-500 dark:border-t-slate-400",
  };
}

// Determine whether a period is part of a consecutive identical double-period block
function getDoublePeriodInfo(daySlots, periodIdx, isTeacherMode) {
  const getVal = (idx) => {
    if (idx < 0 || idx >= daySlots.length) return "";
    const entry = daySlots[idx];
    if (isTeacherMode) return entry?.subject ? normalizeSubjectKey(entry.subject) : "";
    return isFreeSlot(entry) ? "" : normalizeSubjectKey(entry);
  };
  const current = getVal(periodIdx);
  if (!current) return null;
  const prevSame = getVal(periodIdx - 1) === current;
  const nextSame = getVal(periodIdx + 1) === current;
  if (!prevSame && nextSame) return "start";
  if (prevSame && !nextSame) return "end";
  if (prevSame && nextSame) return "mid";
  return null;
}

const RECESS_AFTER_PERIOD = 5;

export default function TimetableView({ profile }) {
  const isTeacher = profile?.role === "staff";
  const isAdmin = profile?.role === "admin";
  const isStudent = profile?.role === "student";
  const selectId = useId();

  const { pushToast } = useNotifications();

  // Selected view: "my_schedule" for personal teacher schedule, or specific class name
  const [selectedView, setSelectedView] = useState(() => {
    if (isTeacher) return "my_schedule";
    if (isStudent && profile?.classAssigned) return profile.classAssigned;
    return "Class 1";
  });

  // View presentation mode on md+: "grid" (weekly matrix) or "day" (daily timeline focus)
  const [viewMode, setViewMode] = useState("grid");
  // Interactive subject spotlight filter key (normalized string or null)
  const [highlightedKey, setHighlightedKey] = useState(null);

  // Real-time Firestore master schedules map
  const [firestoreTimetables, setFirestoreTimetables] = useState({});
  const [todayProxies, setTodayProxies] = useState([]);
  const [loading, setLoading] = useState(true);

  // Admin Editing States
  const [isEditingClass, setIsEditingClass] = useState(false);
  const [editGrid, setEditGrid] = useState({});
  const [savingGrid, setSavingGrid] = useState(false);

  const todayStr = useMemo(() => getLocalDateStr(), []);
  const todayDayName = useMemo(() => getDayNameFromDateStr(todayStr), [todayStr]);
  const isTodayInWeek = DAYS_OF_WEEK.includes(todayDayName);
  const [activeDay, setActiveDay] = useState(() =>
    DAYS_OF_WEEK.includes(todayDayName) ? todayDayName : DAYS_OF_WEEK[0]
  );

  // 1. Listen in real-time to administrative updates in class_timetables
  useEffect(() => {
    const unsub = onSnapshot(collection(db, "class_timetables"), (snap) => {
      const map = {};
      snap.docs.forEach((d) => {
        map[d.id] = d.data().schedule || d.data();
      });
      setFirestoreTimetables(map);
      setLoading(false);
    }, (err) => {
      console.warn("Class timetables listener warning:", err);
      setLoading(false);
    });

    return () => unsub();
  }, []);

  // 2. Listen in real-time to today's active proxy assignments so timetables show live proxy badges
  useEffect(() => {
    const qProx = query(
      collection(db, "proxy_assignments"),
      where("dateStr", "==", todayStr)
    );
    const unsubProx = onSnapshot(qProx, (snap) => {
      setTodayProxies(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => unsubProx();
  }, [todayStr]);

  // 3. Compute live merged master timetable (normalizing any corrupted "â€”" strings to "—")
  const masterTimetables = useMemo(() => {
    const merged = {};
    TIMETABLE_CLASSES.forEach((cls) => {
      const rawSched = firestoreTimetables[cls] || DEFAULT_CLASS_TIMETABLES[cls] || {};
      const cleanSched = {};
      DAYS_OF_WEEK.forEach((day) => {
        const arr = rawSched[day] || [];
        cleanSched[day] = PERIOD_NUMBERS.map((_, idx) => {
          const val = arr[idx];
          return isFreeSlot(val) ? "—" : val;
        });
      });
      merged[cls] = cleanSched;
    });
    return merged;
  }, [firestoreTimetables]);

  // 4. Dynamically derive the teacher's personal schedule across all standards
  const teacherPersonalSchedule = useMemo(() => {
    if (!isTeacher) return { grid: {}, totalLectures: 0 };

    const assignments = Array.isArray(profile?.teachingAssignments)
      ? profile.teachingAssignments
      : [];

    const scheduleGrid = {};
    let totalCount = 0;

    DAYS_OF_WEEK.forEach((day) => {
      scheduleGrid[day] = Array(PERIOD_NUMBERS.length).fill(null);
    });

    TIMETABLE_CLASSES.forEach((className) => {
      const classSchedule = masterTimetables[className];
      if (!classSchedule) return;

      DAYS_OF_WEEK.forEach((day) => {
        const periods = classSchedule[day] || [];
        periods.forEach((subjectInSlot, periodIdx) => {
          if (isFreeSlot(subjectInSlot)) return;

          const matchedAssignment = assignments.find((alloc) => {
            const classMatch = alloc.class === className;
            const subjectMatch = subjectsMatch(alloc.subject, subjectInSlot);
            return classMatch && subjectMatch;
          });

          if (matchedAssignment) {
            scheduleGrid[day][periodIdx] = {
              subject: subjectInSlot,
              className: className,
              romanClass: formatClassRoman(className)
            };
            totalCount++;
          }
        });
      });
    });

    return { grid: scheduleGrid, totalLectures: totalCount };
  }, [isTeacher, profile?.teachingAssignments, masterTimetables]);

  // Class timetable currently in view
  const activeClassSchedule = useMemo(() => {
    if (selectedView === "my_schedule") return null;
    return masterTimetables[selectedView] || null;
  }, [selectedView, masterTimetables]);

  // Derived weekly insights for masthead pills & interactive subject legend
  const scheduleInsights = useMemo(() => {
    const isMine = selectedView === "my_schedule";
    const grid = isMine ? teacherPersonalSchedule.grid : activeClassSchedule;
    if (!grid) return { totalPeriods: 0, doubleBlocks: 0, subjects: [], dayCounts: {} };

    const countsMap = new Map();
    const dayCounts = {};
    let totalPeriods = 0;
    let doubleBlocks = 0;

    DAYS_OF_WEEK.forEach((day) => {
      const slots = grid[day] || [];
      let dayTotal = 0;
      slots.forEach((raw, idx) => {
        const subName = isMine ? raw?.subject : isFreeSlot(raw) ? "" : raw;
        if (!subName) return;
        dayTotal++;
        totalPeriods++;
        const key = normalizeSubjectKey(subName);
        if (!countsMap.has(key)) {
          countsMap.set(key, { key, raw: subName, count: 0, meta: getSubjectMeta(subName) });
        }
        countsMap.get(key).count += 1;

        const doubleInfo = getDoublePeriodInfo(slots, idx, isMine);
        if (doubleInfo === "start") doubleBlocks++;
      });
      dayCounts[day] = dayTotal;
    });

    const subjects = Array.from(countsMap.values()).sort((a, b) => b.count - a.count || a.raw.localeCompare(b.raw));
    return { totalPeriods, doubleBlocks, subjects, dayCounts };
  }, [selectedView, teacherPersonalSchedule, activeClassSchedule]);

  // Reset subject spotlight when switching class or entering edit mode
  const handleSelectView = (nextView) => {
    setSelectedView(nextView);
    setIsEditingClass(false);
    setHighlightedKey(null);
  };

  const toggleHighlight = (rawSubject) => {
    const key = normalizeSubjectKey(rawSubject);
    if (!key) return;
    setHighlightedKey((prev) => (prev === key ? null : key));
  };

  // Admin: Open Edit Mode for Class Timetable
  const handleStartEditClass = () => {
    if (!isAdmin || selectedView === "my_schedule") return;
    const current = activeClassSchedule || {};
    const copy = {};
    DAYS_OF_WEEK.forEach((day) => {
      copy[day] = [...(current[day] || Array(PERIOD_NUMBERS.length).fill("—"))];
    });
    setEditGrid(copy);
    setHighlightedKey(null);
    setViewMode("grid");
    setIsEditingClass(true);
  };

  // Admin: Save updated class timetable to Firestore
  const handleSaveClassTimetable = async () => {
    if (!isAdmin || selectedView === "my_schedule") return;
    setSavingGrid(true);
    try {
      await setDoc(doc(db, "class_timetables", selectedView), {
        class: selectedView,
        schedule: editGrid,
        updatedAt: serverTimestamp(),
        updatedBy: profile?.name || "Administrator"
      }, { merge: true });

      pushToast("Timetable Saved", "Schedule for " + selectedView + " updated and synced live.", "success");
      setIsEditingClass(false);
    } catch (err) {
      console.error("Save timetable error:", err);
      pushToast("Error", "Could not save timetable.", "error");
    } finally {
      setSavingGrid(false);
    }
  };

  const myAssignedProxiesTodayCount = isTeacher
    ? todayProxies.filter((p) => p.proxyTeacherUid === profile.uid && p.status === "Assigned").length
    : 0;

  const activeProxiesForViewToday = useMemo(() => {
    if (!isTodayInWeek) return 0;
    if (selectedView === "my_schedule") {
      return todayProxies.filter((p) => p.proxyTeacherUid === profile.uid && p.status === "Assigned").length;
    }
    return todayProxies.filter((p) => p.className === selectedView && p.status === "Assigned").length;
  }, [isTodayInWeek, selectedView, todayProxies, profile?.uid]);

  // Helper to resolve today's slots for the quick Agenda Ribbon
  const todayRibbonSlots = useMemo(() => {
    if (!isTodayInWeek) return [];
    const isMine = selectedView === "my_schedule";
    const daySlots = (isMine ? teacherPersonalSchedule.grid[todayDayName] : activeClassSchedule?.[todayDayName]) || [];
    return PERIOD_NUMBERS.map((periodNum, idx) => {
      const entry = daySlots[idx];
      const proxyDuty = isMine
        ? todayProxies.find((p) => p.proxyTeacherUid === profile.uid && Number(p.periodNumber) === periodNum && p.status === "Assigned")
        : todayProxies.find((p) => p.className === selectedView && Number(p.periodNumber) === periodNum && p.status === "Assigned");
      const rawSubject = isMine ? (proxyDuty ? proxyDuty.subject : entry?.subject) : isFreeSlot(entry) ? "" : entry;
      return {
        periodNum,
        rawSubject,
        meta: rawSubject ? getSubjectMeta(rawSubject) : null,
        proxyDuty,
        subLabel: isMine
          ? proxyDuty
            ? `${proxyDuty.className} (Proxy)`
            : entry?.className || ""
          : proxyDuty
          ? `Proxy: ${proxyDuty.proxyTeacherName}`
          : "",
      };
    });
  }, [isTodayInWeek, selectedView, teacherPersonalSchedule, activeClassSchedule, todayDayName, todayProxies, profile?.uid]);

  const userHomeClass = profile?.classAssigned && profile.classAssigned !== "None" ? profile.classAssigned : null;
  const romanTitle = selectedView !== "my_schedule" ? formatClassRoman(selectedView) : null;

  return (
    <div className="space-y-5 animate-in fade-in pb-12">
      {/* 1. ACADEMIC TIMETABLE MASTHEAD */}
      <section className="academic-masthead p-5 sm:p-6 no-print">
        <div className="absolute inset-0 bg-academic-pattern opacity-45 pointer-events-none" aria-hidden="true" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-300">
                G.E.S. Academic Schedule
              </span>
              {isEditingClass ? (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-amber-500/25 border border-amber-400/50 text-[11px] font-semibold text-amber-100">
                  <Edit2 size={11} /> Editing Mode
                </span>
              ) : isTodayInWeek ? (
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-gold-400/15 border border-gold-400/40 text-[11px] font-semibold text-gold-100">
                  <span className="w-1.5 h-1.5 rounded-full bg-gold-400" />
                  Today: {todayDayName}
                </span>
              ) : null}
            </div>

            <div className="flex flex-wrap items-baseline gap-2.5">
              <h1 className="font-display text-2xl sm:text-[1.8rem] font-semibold tracking-tight text-white leading-tight">
                {selectedView === "my_schedule" ? "My Teaching Schedule" : `${selectedView} Timetable`}
              </h1>
              {romanTitle && (
                <span className="inline-flex items-center px-2 py-0.5 rounded bg-white/10 border border-white/20 text-xs font-semibold text-gold-200 tracking-wider">
                  STD {romanTitle}
                </span>
              )}
            </div>

            {/* Live Schedule Metadata Pills */}
            <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/10 border border-white/15 text-slate-100 tabular-nums">
                <Calendar size={12} className="text-gold-300 shrink-0" />
                {scheduleInsights.totalPeriods} Periods / wk
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/10 border border-white/15 text-slate-100 tabular-nums">
                <Layers size={12} className="text-navy-200 shrink-0" />
                {scheduleInsights.subjects.length} Subjects
              </span>
              {scheduleInsights.doubleBlocks > 0 && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/10 border border-white/15 text-slate-100 tabular-nums">
                  <Sparkles size={12} className="text-emerald-300 shrink-0" />
                  {scheduleInsights.doubleBlocks} Double {scheduleInsights.doubleBlocks === 1 ? "Block" : "Blocks"}
                </span>
              )}
              {activeProxiesForViewToday > 0 && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-500/25 border border-amber-400/50 text-amber-100 font-semibold tabular-nums">
                  <ArrowRightLeft size={12} className="text-amber-300 shrink-0" />
                  {activeProxiesForViewToday} Proxy Today
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-md bg-white/10 hover:bg-white/20 border border-white/25 text-white text-xs font-semibold transition-colors"
              title="Print Timetable"
            >
              <Printer size={15} /> Print
            </button>

            {isAdmin && selectedView !== "my_schedule" && !isEditingClass && (
              <button
                type="button"
                onClick={handleStartEditClass}
                className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-md bg-white hover:bg-gold-50 text-navy-900 text-xs font-semibold shadow-sm transition-colors"
              >
                <Edit2 size={14} /> Edit Slots
              </button>
            )}

            {isEditingClass && (
              <>
                <button
                  type="button"
                  onClick={() => setIsEditingClass(false)}
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-md bg-white/10 hover:bg-white/20 border border-white/25 text-white text-xs font-semibold transition-colors"
                >
                  <X size={14} /> Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveClassTimetable}
                  disabled={savingGrid}
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-sm transition-colors disabled:opacity-50"
                >
                  {savingGrid ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                  {savingGrid ? "Saving..." : "Save Master"}
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      {/* 2. CLASS SWITCHER & VIEW MODE CONTROL DECK */}
      <div className="surface-card p-3.5 sm:p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3.5 no-print">
        {/* Mobile dropdown selector (< md) */}
        <div className="flex items-center gap-3 md:hidden">
          <div className="w-9 h-9 rounded-md bg-navy-50 dark:bg-navy-500/20 text-navy-700 dark:text-navy-300 ring-1 ring-inset ring-navy-600/15 dark:ring-navy-400/25 flex items-center justify-center shrink-0">
            <Filter size={15} />
          </div>
          <div className="relative flex-1">
            <label htmlFor={selectId} className="sr-only">Select Schedule</label>
            <select
              id={selectId}
              value={selectedView}
              onChange={(e) => handleSelectView(e.target.value)}
              className="control-input h-10 pr-9 cursor-pointer"
            >
              {isTeacher && (
                <option value="my_schedule">My Teaching Schedule (Personal Load)</option>
              )}
              <optgroup label="Class Master Schedules">
                {TIMETABLE_CLASSES.map((c) => (
                  <option key={c} value={c}>
                    {c} ({formatClassRoman(c)}) Timetable
                  </option>
                ))}
              </optgroup>
            </select>
            <ChevronDown size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          </div>
        </div>

        {/* Desktop & Tablet Quick Pill Strip (md+) */}
        <div className="hidden md:flex items-center gap-1.5 flex-wrap" role="group" aria-label="Switch class schedule">
          {isTeacher && (
            <button
              type="button"
              onClick={() => handleSelectView("my_schedule")}
              aria-pressed={selectedView === "my_schedule"}
              className={`h-9 px-3 rounded-md text-xs font-semibold border transition-colors inline-flex items-center gap-1.5 ${
                selectedView === "my_schedule"
                  ? "bg-navy-700 border-navy-700 text-white shadow-2xs dark:bg-navy-500 dark:border-navy-400"
                  : "bg-slate-50 border-slate-200 text-slate-700 hover:border-navy-300 hover:bg-navy-50/60 dark:bg-slate-850 dark:border-slate-700 dark:text-slate-200 dark:hover:border-navy-400"
              }`}
            >
              <GraduationCap size={14} /> My Load
            </button>
          )}
          {isTeacher && <span className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-0.5" aria-hidden="true" />}
          {TIMETABLE_CLASSES.map((cls) => {
            const active = selectedView === cls;
            const isOwnClass = userHomeClass === cls;
            return (
              <button
                key={cls}
                type="button"
                onClick={() => handleSelectView(cls)}
                aria-pressed={active}
                title={isOwnClass ? `${cls} (Your assigned class)` : `${cls} Timetable`}
                className={`relative h-9 min-w-[46px] px-2.5 rounded-md text-xs font-semibold border transition-colors tabular-nums ${
                  active
                    ? "bg-navy-700 border-navy-700 text-white shadow-2xs dark:bg-navy-500 dark:border-navy-400"
                    : "bg-slate-50 border-slate-200 text-slate-700 hover:border-navy-300 hover:bg-navy-50/60 dark:bg-slate-850 dark:border-slate-700 dark:text-slate-200 dark:hover:border-navy-400"
                }`}
              >
                <span>{formatClassRoman(cls)}</span>
                {isOwnClass && (
                  <span
                    className={`absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full ring-2 ring-white dark:ring-slate-900 ${
                      active ? "bg-gold-400" : "bg-gold-500"
                    }`}
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* View Mode Switcher (md+) */}
        <div className="hidden md:flex items-center gap-2 shrink-0">
          {highlightedKey && (
            <button
              type="button"
              onClick={() => setHighlightedKey(null)}
              className="h-9 px-3 rounded-md bg-gold-50 border border-gold-300 text-gold-900 dark:bg-gold-500/15 dark:border-gold-500/40 dark:text-gold-200 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-gold-100 dark:hover:bg-gold-500/25 transition-colors"
            >
              <X size={13} /> Clear filter
            </button>
          )}
          {!isEditingClass && (
            <div
              className="inline-flex bg-slate-100 dark:bg-slate-950 p-1 rounded-md border border-slate-200/90 dark:border-slate-800"
              role="group"
              aria-label="Timetable layout mode"
            >
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                aria-pressed={viewMode === "grid"}
                className={`h-7 px-2.5 rounded text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  viewMode === "grid"
                    ? "bg-white dark:bg-slate-850 text-navy-900 dark:text-white shadow-2xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                <LayoutGrid size={13} /> Weekly Grid
              </button>
              <button
                type="button"
                onClick={() => setViewMode("day")}
                aria-pressed={viewMode === "day"}
                className={`h-7 px-2.5 rounded text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  viewMode === "day"
                    ? "bg-white dark:bg-slate-850 text-navy-900 dark:text-white shadow-2xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                <CalendarDays size={13} /> Daily Focus
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 3. TEACHER PERSONAL KPI ROW */}
      {selectedView === "my_schedule" && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 no-print">
          <StatCard
            label="Weekly Regular Load"
            value={teacherPersonalSchedule.totalLectures}
            icon={Calendar}
            tone="navy"
            meta="Lectures / Week"
          />
          <StatCard
            label="Today's Proxy Duties"
            value={myAssignedProxiesTodayCount}
            icon={ArrowRightLeft}
            tone={myAssignedProxiesTodayCount > 0 ? "amber" : "slate"}
            meta={myAssignedProxiesTodayCount > 0 ? "Active substitutions today" : "No substitutions assigned"}
          />
          <StatCard
            label="Faculty Assignment"
            value={userHomeClass || "Specialist"}
            icon={GraduationCap}
            tone="gold"
            meta={userHomeClass ? "Class Teacher In-Charge" : "Roaming Subject Teacher"}
          />
        </div>
      )}

      {/* 4. TODAY'S AGENDA RIBBON (desktop Weekly Grid mode, non-editing) */}
      {!loading && !isEditingClass && viewMode === "grid" && isTodayInWeek && (
        <div className="hidden md:block surface-card p-4 no-print">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-gold-500" aria-hidden="true" />
              <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-navy-800 dark:text-gold-300">
                Today&apos;s Agenda &bull; {todayDayName}
              </h2>
            </div>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Click any subject to spotlight it across the week
            </span>
          </div>

          <div className="flex items-stretch gap-1.5 lg:gap-2 overflow-x-auto scroll-thin pb-0.5">
            {todayRibbonSlots.map((item) => {
              const Icon = item.meta?.icon;
              const itemKey = normalizeSubjectKey(item.rawSubject);
              const isSpotlight = highlightedKey && itemKey === highlightedKey;
              const isDimmed = highlightedKey && itemKey && itemKey !== highlightedKey;

              return (
                <React.Fragment key={item.periodNum}>
                  {item.rawSubject && item.meta ? (
                    <button
                      type="button"
                      onClick={() => toggleHighlight(item.rawSubject)}
                      aria-pressed={!!isSpotlight}
                      className={`flex-1 min-w-[60px] lg:min-w-[76px] text-left rounded-md border border-t-[3px] ${item.meta.topBar} px-1.5 lg:px-2 py-2 transition-all duration-150 ${
                        item.proxyDuty
                          ? "bg-amber-50/90 border-amber-300 dark:bg-amber-950/40 dark:border-amber-700"
                          : "bg-slate-50/80 border-slate-200/90 hover:bg-white dark:bg-slate-850 dark:border-slate-700/80 dark:hover:bg-slate-800"
                      } ${
                        isSpotlight
                          ? "ring-2 ring-navy-600 dark:ring-gold-400 shadow-sm"
                          : isDimmed
                          ? "opacity-35"
                          : ""
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                          P{item.periodNum}
                        </span>
                        {Icon && <Icon size={12} className="text-slate-500 dark:text-slate-400 shrink-0" />}
                      </div>
                      <p className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 truncate leading-tight">
                        {item.meta.shortLabel}
                      </p>
                      {item.subLabel && (
                        <p className="text-[9.5px] font-medium text-amber-800 dark:text-amber-300 truncate mt-0.5">
                          {item.subLabel}
                        </p>
                      )}
                    </button>
                  ) : (
                    <div className="flex-1 min-w-[48px] lg:min-w-[60px] rounded-md border border-dashed border-slate-200 dark:border-slate-800 timetable-free-slot px-1.5 lg:px-2 py-2 flex flex-col justify-between">
                      <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 tabular-nums">
                        P{item.periodNum}
                      </span>
                      <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500">Free</span>
                    </div>
                  )}

                  {item.periodNum === RECESS_AFTER_PERIOD && (
                    <div
                      className="shrink-0 w-6 lg:w-7 py-1.5 rounded-md bg-gold-50 dark:bg-gold-950/35 border border-gold-300/70 dark:border-gold-700/60 flex flex-col items-center justify-center gap-1 text-gold-700 dark:text-gold-300"
                      title="Mid-Session Recess / Break"
                    >
                      <Coffee size={10} className="shrink-0" />
                      <span className="text-[7.5px] font-bold uppercase leading-none tracking-[0.06em] [writing-mode:vertical-lr] rotate-180">
                        Break
                      </span>
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      )}

      {/* 5. MAIN TIMETABLE CARD (PRINTABLE SECTION) */}
      {loading ? (
        <SkeletonTable rows={6} cols={6} />
      ) : (
        <div className="surface-card overflow-hidden print-section border-t-[2.5px] border-t-navy-700 dark:border-t-gold-500">
          {/* Card Header (visible cleanly in print too) */}
          <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/60 dark:bg-slate-900">
            <div>
              <h3 className="text-base font-semibold text-navy-900 dark:text-slate-100 font-display">
                {selectedView === "my_schedule"
                  ? "Personal Weekly Routine"
                  : `${selectedView} (${formatClassRoman(selectedView)}) Weekly Schedule`}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {selectedView === "my_schedule"
                  ? `Faculty: ${profile?.name || "Teacher"} • Amber slots indicate today's proxy substitutions`
                  : "Gowalkot Education Society • Monday–Saturday • Periods 1–9"}
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 no-print">
              {highlightedKey ? (
                <button
                  type="button"
                  onClick={() => setHighlightedKey(null)}
                  className="md:hidden text-xs font-semibold text-navy-700 dark:text-gold-300 underline"
                >
                  Clear highlight
                </button>
              ) : (
                <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-700">
                  <span className="w-2 h-2 rounded-full bg-gold-500" />
                  Today Highlighted
                </span>
              )}
            </div>
          </div>

          {/* A. DAILY TIMELINE FOCUS VIEW (Always shown on < md, toggleable on md+) */}
          <div className={`${viewMode === "day" && !isEditingClass ? "block" : "md:hidden"} p-4 sm:p-5 space-y-4`}>
            <div className="grid grid-cols-6 gap-1.5" role="tablist" aria-label="Select day">
              {DAYS_OF_WEEK.map((day) => {
                const active = activeDay === day;
                const isToday = todayDayName === day;
                const count = scheduleInsights.dayCounts[day] || 0;
                return (
                  <button
                    key={day}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveDay(day)}
                    className={`min-h-[44px] px-1 py-1.5 rounded-md text-xs font-semibold flex flex-col items-center justify-center gap-0.5 border transition-colors ${
                      active
                        ? "bg-navy-700 text-white border-navy-700 shadow-sm dark:bg-navy-500 dark:border-navy-400"
                        : isToday
                        ? "bg-gold-50/90 text-gold-900 border-gold-300 dark:bg-gold-500/15 dark:text-gold-200 dark:border-gold-500/40"
                        : "bg-slate-50 dark:bg-slate-850 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-navy-300"
                    }`}
                  >
                    <span className="flex items-center gap-1 whitespace-nowrap">
                      <span className="sm:hidden">{day.slice(0, 3)}</span>
                      <span className="hidden sm:inline">{day.slice(0, 3)}</span>
                      {isToday && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${active ? "bg-gold-300" : "bg-gold-500"}`}
                          aria-label="Today"
                        />
                      )}
                    </span>
                    <span className={`hidden sm:inline text-[10px] font-medium tabular-nums ${active ? "text-navy-100" : "text-slate-400 dark:text-slate-500"}`}>
                      {count} {count === 1 ? "slot" : "slots"}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2.5">
              {PERIOD_NUMBERS.map((periodNum) => {
                const periodIdx = periodNum - 1;
                const isCurrentDay = todayDayName === activeDay;

                if (selectedView === "my_schedule") {
                  const daySlots = teacherPersonalSchedule.grid[activeDay] || [];
                  const slot = daySlots[periodIdx];
                  const doubleInfo = getDoublePeriodInfo(daySlots, periodIdx, true);
                  const proxyDutyForMe = isCurrentDay
                    ? todayProxies.find(
                        (p) =>
                          p.proxyTeacherUid === profile.uid &&
                          Number(p.periodNumber) === Number(periodNum) &&
                          p.status === "Assigned"
                      )
                    : null;
                  const coveredBySomeone =
                    isCurrentDay && slot
                      ? todayProxies.find(
                          (p) =>
                            p.absentTeacherUid === profile.uid &&
                            Number(p.periodNumber) === Number(periodNum) &&
                            p.status === "Assigned"
                        )
                      : null;
                  const meta = proxyDutyForMe
                    ? getSubjectMeta(proxyDutyForMe.subject)
                    : slot
                    ? getSubjectMeta(slot.subject)
                    : null;
                  const Icon = meta?.icon;

                  return (
                    <React.Fragment key={periodNum}>
                      <div
                        className={`p-3.5 rounded-lg border border-l-[4px] flex items-center justify-between gap-3 transition-colors ${
                          proxyDutyForMe
                            ? "bg-amber-50/90 dark:bg-amber-950/35 border-amber-300 border-l-amber-500 dark:border-amber-700"
                            : slot && meta
                            ? meta.card
                            : "timetable-free-slot border-dashed border-slate-200 border-l-slate-300 dark:border-slate-700 dark:border-l-slate-600"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-10 h-10 rounded-md bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-700 text-xs font-bold text-navy-900 dark:text-slate-100 tabular-nums flex items-center justify-center shrink-0">
                            P{periodNum}
                          </span>
                          {Icon && (
                            <div className={`w-9 h-9 rounded-md flex items-center justify-center shrink-0 ${meta.iconBox}`}>
                              <Icon size={17} />
                            </div>
                          )}
                          {proxyDutyForMe ? (
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-sm font-semibold text-amber-950 dark:text-amber-100">
                                  {proxyDutyForMe.subject}
                                </span>
                                <StatusBadge tone="amber">Proxy Duty</StatusBadge>
                              </div>
                              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 truncate">
                                {proxyDutyForMe.className} ({formatClassRoman(proxyDutyForMe.className)}) &bull; For {proxyDutyForMe.absentTeacherName}
                              </p>
                            </div>
                          ) : slot ? (
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <p className="text-sm font-semibold truncate">{slot.subject}</p>
                                {doubleInfo === "start" && (
                                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white/70 dark:bg-slate-900/60 border border-current/20">
                                    Double 1/2
                                  </span>
                                )}
                                {doubleInfo === "end" && (
                                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white/70 dark:bg-slate-900/60 border border-current/20">
                                    Double 2/2
                                  </span>
                                )}
                              </div>
                              <p className="text-xs opacity-80 mt-0.5">
                                {slot.className} ({slot.romanClass}) &bull; {meta?.category}
                              </p>
                            </div>
                          ) : (
                            <div>
                              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Free Period</p>
                              <p className="text-[11px] text-slate-400 dark:text-slate-500">Preparation / Planning slot</p>
                            </div>
                          )}
                        </div>
                        {coveredBySomeone && (
                          <StatusBadge tone="emerald">
                            Proxy: {coveredBySomeone.proxyTeacherName}
                          </StatusBadge>
                        )}
                      </div>
                      {periodNum === RECESS_AFTER_PERIOD && <MobileBreakDivider />}
                    </React.Fragment>
                  );
                }

                // Class Master daily card
                const daySlots = (isEditingClass ? editGrid[activeDay] : activeClassSchedule?.[activeDay]) || [];
                const rawVal = daySlots[periodIdx];
                const val = isFreeSlot(rawVal) ? "—" : rawVal;
                const meta = val !== "—" ? getSubjectMeta(val) : null;
                const Icon = meta?.icon;
                const doubleInfo = getDoublePeriodInfo(daySlots, periodIdx, false);
                const classProxyToday = isCurrentDay
                  ? todayProxies.find(
                      (p) =>
                        p.className === selectedView &&
                        Number(p.periodNumber) === Number(periodNum) &&
                        p.status === "Assigned"
                    )
                  : null;

                return (
                  <React.Fragment key={periodNum}>
                    <div
                      className={`p-3.5 rounded-lg border border-l-[4px] flex items-center justify-between gap-3 transition-colors ${
                        isEditingClass
                          ? "bg-slate-50 border-slate-200 border-l-navy-500 dark:bg-slate-850 dark:border-slate-700"
                          : meta
                          ? meta.card
                          : "timetable-free-slot border-dashed border-slate-200 border-l-slate-300 dark:border-slate-700 dark:border-l-slate-600"
                      }`}
                    >
                      <span className="w-10 h-10 rounded-md bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-700 text-xs font-bold text-navy-900 dark:text-slate-100 tabular-nums flex items-center justify-center shrink-0">
                        P{periodNum}
                      </span>

                      {isEditingClass ? (
                        <select
                          aria-label={`${activeDay} Period ${periodNum} subject`}
                          value={val}
                          onChange={(e) => {
                            const newSub = e.target.value;
                            setEditGrid((prev) => {
                              const next = { ...prev };
                              next[activeDay] = [...next[activeDay]];
                              next[activeDay][periodIdx] = newSub;
                              return next;
                            });
                          }}
                          className="control-input h-9 text-xs flex-1"
                        >
                          <option value="—">— (Free)</option>
                          {getSubjectsForClass(selectedView).map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      ) : meta ? (
                        <div className="flex-1 flex items-center justify-between gap-2 min-w-0">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {Icon && (
                              <div className={`w-9 h-9 rounded-md flex items-center justify-center shrink-0 ${meta.iconBox}`}>
                                <Icon size={17} />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-sm font-semibold leading-tight">{meta.shortLabel}</span>
                                {doubleInfo === "start" && (
                                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white/75 dark:bg-slate-900/60 border border-current/20">
                                    Double 1/2
                                  </span>
                                )}
                                {doubleInfo === "end" && (
                                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white/75 dark:bg-slate-900/60 border border-current/20">
                                    Double 2/2
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] opacity-80 font-medium mt-0.5">{meta.category}</p>
                            </div>
                          </div>
                          {classProxyToday && (
                            <StatusBadge tone="amber">Proxy: {classProxyToday.proxyTeacherName}</StatusBadge>
                          )}
                        </div>
                      ) : (
                        <div className="flex-1 flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-400 dark:text-slate-500">Free Slot</span>
                          <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-600">
                            No Class
                          </span>
                        </div>
                      )}
                    </div>
                    {periodNum === RECESS_AFTER_PERIOD && <MobileBreakDivider />}
                  </React.Fragment>
                );
              })}
            </div>
          </div>

          {/* B. DESKTOP & TABLET WEEKLY MATRIX VIEW (md+) */}
          <div
            className={`${viewMode === "day" && !isEditingClass ? "hidden" : "hidden md:block"} overflow-x-auto scroll-thin`}
            tabIndex={0}
            role="region"
            aria-label="Weekly timetable matrix"
          >
            <table className="w-full table-fixed text-left border-separate border-spacing-0 min-w-full">
              <thead className="sticky top-0 z-20">
                <tr className="bg-[#0f2b46] dark:bg-[#081728] text-[11px] font-semibold uppercase tracking-wider text-slate-100">
                  <th className="sticky left-0 z-30 bg-[#0f2b46] dark:bg-[#081728] px-2 lg:px-3 py-3 text-center w-[54px] lg:w-[88px] border-b border-r border-[#1f4268] dark:border-slate-700/80">
                    Period
                  </th>
                  {DAYS_OF_WEEK.map((day) => {
                    const isCurrentDay = todayDayName === day;
                    return (
                      <th
                        key={day}
                        className={`px-1.5 lg:px-2.5 py-2.5 text-center border-r last:border-r-0 border-[#1f4268] dark:border-slate-700/80 ${
                          isCurrentDay
                            ? "bg-gold-500/20 text-gold-200 border-b-2 border-b-gold-400"
                            : "border-b border-[#1f4268] dark:border-slate-700/80"
                        }`}
                      >
                        <div className="flex flex-col items-center justify-center leading-tight">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="hidden lg:inline">{day}</span>
                            <span className="lg:hidden">{day.slice(0, 3)}</span>
                            {isCurrentDay && (
                              <span className="w-1.5 h-1.5 rounded-full bg-gold-400 shrink-0" title="Today" />
                            )}
                          </span>
                          {isCurrentDay && (
                            <span className="hidden lg:inline text-[9px] font-bold tracking-[0.12em] text-gold-300 mt-0.5">
                              TODAY
                            </span>
                          )}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="text-xs">
                {PERIOD_NUMBERS.map((periodNum) => {
                  const periodIdx = periodNum - 1;

                  return (
                    <React.Fragment key={periodNum}>
                      <tr className="group">
                        <th
                          scope="row"
                          className="sticky left-0 z-10 bg-slate-50/95 dark:bg-slate-900 px-1.5 lg:px-3 py-2 text-center font-semibold text-navy-800 dark:text-slate-200 whitespace-nowrap border-b border-r border-slate-200/90 dark:border-slate-800 tabular-nums align-middle"
                        >
                          <span className="inline-flex flex-col items-center leading-none">
                            <span className="text-[11px] lg:text-xs font-bold">
                              <span className="hidden lg:inline">P</span>{periodNum}
                            </span>
                            <span className="hidden lg:inline text-[9px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500 mt-1">
                              {periodNum <= RECESS_AFTER_PERIOD ? "Part I" : "Part II"}
                            </span>
                          </span>
                        </th>

                        {DAYS_OF_WEEK.map((day) => {
                          const isCurrentDay = todayDayName === day;

                          if (selectedView === "my_schedule") {
                            const daySlots = teacherPersonalSchedule.grid[day] || [];
                            const slot = daySlots[periodIdx];
                            const doubleInfo = getDoublePeriodInfo(daySlots, periodIdx, true);

                            const proxyDutyForMe = isCurrentDay
                              ? todayProxies.find(
                                  (p) =>
                                    p.proxyTeacherUid === profile.uid &&
                                    Number(p.periodNumber) === Number(periodNum) &&
                                    p.status === "Assigned"
                                )
                              : null;

                            const coveredBySomeone =
                              isCurrentDay && slot
                                ? todayProxies.find(
                                    (p) =>
                                      p.absentTeacherUid === profile.uid &&
                                      Number(p.periodNumber) === Number(periodNum) &&
                                      p.status === "Assigned"
                                  )
                                : null;

                            const effectiveSub = proxyDutyForMe ? proxyDutyForMe.subject : slot?.subject;
                            const slotKey = normalizeSubjectKey(effectiveSub);
                            const isMatch = highlightedKey && slotKey === highlightedKey;
                            const isDimmed = highlightedKey && slotKey !== highlightedKey;
                            const meta = slot ? getSubjectMeta(slot.subject) : null;
                            const Icon = meta?.icon;

                            return (
                              <td
                                key={day}
                                className={`p-1 lg:p-1.5 border-b border-r last:border-r-0 border-slate-200/80 dark:border-slate-800 align-stretch ${
                                  isCurrentDay ? "bg-gold-50/40 dark:bg-gold-950/15" : "bg-white dark:bg-slate-900"
                                }`}
                              >
                                {proxyDutyForMe ? (
                                  <button
                                    type="button"
                                    onClick={() => toggleHighlight(proxyDutyForMe.subject)}
                                    title={`${proxyDutyForMe.subject} — Proxy for ${proxyDutyForMe.absentTeacherName}`}
                                    className={`w-full min-h-[58px] p-1.5 lg:p-2 rounded-md bg-amber-50 dark:bg-amber-950/50 border border-l-[3px] border-amber-300 border-l-amber-500 dark:border-amber-700 text-left flex flex-col justify-between gap-1 transition-all duration-150 ${
                                      isMatch ? "ring-2 ring-navy-600 dark:ring-gold-400" : isDimmed ? "opacity-25 saturate-50" : "hover:shadow-xs"
                                    }`}
                                  >
                                    <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-200/80 dark:bg-amber-500/25 text-amber-950 dark:text-amber-200 text-[9px] font-bold uppercase tracking-wider w-fit">
                                      Proxy
                                    </span>
                                    <span className="text-[11px] lg:text-xs font-semibold text-slate-900 dark:text-amber-100 leading-tight break-words">
                                      {proxyDutyForMe.subject}
                                    </span>
                                    <span className="text-[10px] text-amber-900/80 dark:text-amber-300/90 tabular-nums truncate">
                                      {proxyDutyForMe.className} ({formatClassRoman(proxyDutyForMe.className)})
                                    </span>
                                  </button>
                                ) : slot && meta ? (
                                  <button
                                    type="button"
                                    onClick={() => toggleHighlight(slot.subject)}
                                    title={`${slot.subject} — ${slot.className} (${slot.romanClass})`}
                                    className={`w-full min-h-[58px] p-1.5 lg:p-2 rounded-md border border-l-[3px] text-left flex flex-col justify-between gap-1 transition-all duration-150 ${meta.card} ${
                                      isMatch
                                        ? "ring-2 ring-navy-700 dark:ring-gold-400 shadow-sm scale-[1.01]"
                                        : isDimmed
                                        ? "opacity-25 saturate-50"
                                        : "hover:ring-1 hover:ring-navy-400/50 dark:hover:ring-gold-400/50"
                                    }`}
                                  >
                                    <div className="flex items-start justify-between gap-1">
                                      <span className="text-[11px] lg:text-xs font-semibold leading-tight break-words">
                                        {meta.shortLabel}
                                      </span>
                                      {Icon && <Icon size={12} className="hidden lg:block opacity-70 shrink-0 mt-0.5" />}
                                    </div>
                                    <div className="flex items-center justify-between gap-1">
                                      <span className="text-[10px] opacity-80 font-medium tabular-nums truncate">
                                        {slot.romanClass} &bull; {slot.className.replace("Class ", "C")}
                                      </span>
                                      {(doubleInfo === "start" || doubleInfo === "end") && (
                                        <span className="hidden lg:inline text-[9px] font-bold px-1 rounded bg-white/70 dark:bg-slate-900/50 border border-current/20">
                                          2×
                                        </span>
                                      )}
                                    </div>
                                    {coveredBySomeone && (
                                      <span className="text-[9.5px] font-semibold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-500/25 dark:text-emerald-200 truncate">
                                        Proxy: {coveredBySomeone.proxyTeacherName}
                                      </span>
                                    )}
                                  </button>
                                ) : (
                                  <div className="w-full min-h-[58px] rounded-md border border-dashed border-slate-200/80 dark:border-slate-800 timetable-free-slot flex items-center justify-center">
                                    <span className="text-[10px] font-medium text-slate-400/80 dark:text-slate-600 select-none">
                                      Free
                                    </span>
                                  </div>
                                )}
                              </td>
                            );
                          }

                          // Class Master View Cell
                          const daySlots = (isEditingClass ? editGrid[day] : activeClassSchedule?.[day]) || [];
                          const rawVal = daySlots[periodIdx];
                          const val = isFreeSlot(rawVal) ? "—" : rawVal;
                          const doubleInfo = getDoublePeriodInfo(daySlots, periodIdx, false);

                          const classProxyToday = isCurrentDay
                            ? todayProxies.find(
                                (p) =>
                                  p.className === selectedView &&
                                  Number(p.periodNumber) === Number(periodNum) &&
                                  p.status === "Assigned"
                              )
                            : null;

                          if (isEditingClass) {
                            const availableSubs = getSubjectsForClass(selectedView);
                            return (
                              <td
                                key={day}
                                className="p-1.5 border-b border-r last:border-r-0 border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900"
                              >
                                <select
                                  aria-label={`${day} Period ${periodNum} subject`}
                                  value={val}
                                  onChange={(e) => {
                                    const newSub = e.target.value;
                                    setEditGrid((prev) => {
                                      const next = { ...prev };
                                      next[day] = [...next[day]];
                                      next[day][periodIdx] = newSub;
                                      return next;
                                    });
                                  }}
                                  className="control-input h-9 px-2 text-[11px] lg:text-xs"
                                >
                                  <option value="—">— (Free)</option>
                                  {availableSubs.map((s) => (
                                    <option key={s} value={s}>{s}</option>
                                  ))}
                                </select>
                              </td>
                            );
                          }

                          const meta = val !== "—" ? getSubjectMeta(val) : null;
                          const Icon = meta?.icon;
                          const slotKey = normalizeSubjectKey(val);
                          const isMatch = highlightedKey && slotKey === highlightedKey;
                          const isDimmed = highlightedKey && slotKey !== highlightedKey;

                          return (
                            <td
                              key={day}
                              className={`p-1 lg:p-1.5 border-b border-r last:border-r-0 border-slate-200/80 dark:border-slate-800 align-stretch ${
                                isCurrentDay ? "bg-gold-50/40 dark:bg-gold-950/15" : "bg-white dark:bg-slate-900"
                              }`}
                            >
                              {meta ? (
                                <button
                                  type="button"
                                  onClick={() => toggleHighlight(val)}
                                  title={`${val}${doubleInfo ? " (Double period)" : ""} — click to highlight all slots`}
                                  className={`w-full min-h-[54px] lg:min-h-[60px] p-1.5 lg:p-2 rounded-md border border-l-[3px] text-left flex flex-col justify-between gap-1 transition-all duration-150 ${meta.card} ${
                                    isMatch
                                      ? "ring-2 ring-navy-700 dark:ring-gold-400 shadow-sm scale-[1.01]"
                                      : isDimmed
                                      ? "opacity-25 saturate-50"
                                      : "hover:ring-1 hover:ring-navy-400/50 dark:hover:ring-gold-400/50"
                                  }`}
                                >
                                  <div className="flex items-start justify-between gap-1">
                                    <span className="text-[11px] lg:text-xs font-semibold leading-tight break-words">
                                      {meta.shortLabel}
                                    </span>
                                    {Icon && <Icon size={13} className="hidden lg:block opacity-65 shrink-0 mt-0.5" />}
                                  </div>

                                  <div className="flex items-center justify-between gap-1 min-w-0">
                                    <span className="hidden lg:inline text-[10px] font-medium opacity-70 truncate">
                                      {meta.category}
                                    </span>
                                    {(doubleInfo === "start" || doubleInfo === "end") && (
                                      <span className="inline-flex items-center text-[9px] font-bold px-1 rounded bg-white/75 dark:bg-slate-900/55 border border-current/20 shrink-0 tabular-nums">
                                        {doubleInfo === "start" ? "2× ①" : "2× ②"}
                                      </span>
                                    )}
                                  </div>

                                  {classProxyToday && (
                                    <span className="text-[9.5px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 dark:bg-amber-500/25 dark:text-amber-200 border border-amber-300/70 dark:border-amber-500/40 truncate">
                                      Proxy: {classProxyToday.proxyTeacherName}
                                    </span>
                                  )}
                                </button>
                              ) : (
                                <div className="w-full min-h-[54px] lg:min-h-[60px] rounded-md border border-dashed border-slate-200/80 dark:border-slate-800 timetable-free-slot flex items-center justify-center">
                                  <span className="text-[10px] font-medium text-slate-400/80 dark:text-slate-600 select-none">
                                    Free
                                  </span>
                                </div>
                              )}
                            </td>
                          );
                        })}
                      </tr>

                      {periodNum === RECESS_AFTER_PERIOD && (
                        <tr className="bg-gradient-to-r from-gold-50 via-gold-100/70 to-gold-50 dark:from-gold-950/35 dark:via-gold-900/25 dark:to-gold-950/35">
                          <td
                            colSpan={DAYS_OF_WEEK.length + 1}
                            className="py-2 px-4 border-b border-gold-300/70 dark:border-gold-700/50 text-center"
                          >
                            <span className="sticky left-4 inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-gold-900 dark:text-gold-300">
                              <Coffee size={13} className="text-gold-600 dark:text-gold-400 shrink-0" />
                              Mid-Session Recess / Break
                            </span>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 6. INTERACTIVE SUBJECT BREAKDOWN & SPOTLIGHT BAR */}
      {!loading && !isEditingClass && scheduleInsights.subjects.length > 0 && (
        <section className="surface-card p-4 sm:p-5 space-y-3 no-print">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers size={15} className="text-navy-700 dark:text-gold-400" />
              <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-navy-900 dark:text-slate-100">
                Subject Load &amp; Spotlight Filter
              </h3>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {highlightedKey ? "Showing matching slots across the week" : "Select a subject to highlight all its periods"}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {scheduleInsights.subjects.map(({ key, raw, count, meta }) => {
              const Icon = meta.icon;
              const active = highlightedKey === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => toggleHighlight(raw)}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border text-xs font-semibold transition-all duration-150 ${
                    active ? `${meta.chipActive} shadow-xs` : meta.chipIdle
                  }`}
                >
                  <Icon size={13} className="shrink-0 opacity-85" />
                  <span>{meta.shortLabel}</span>
                  <span
                    className={`ml-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums ${
                      active
                        ? "bg-white/25 text-current"
                        : "bg-white/75 text-slate-700 dark:bg-slate-900/60 dark:text-slate-200"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
            {highlightedKey && (
              <button
                type="button"
                onClick={() => setHighlightedKey(null)}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-850 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <X size={13} /> Reset
              </button>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

function MobileBreakDivider() {
  return (
    <div className="flex items-center gap-2.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-gold-800 dark:text-gold-300">
      <div className="h-px flex-1 bg-gold-300/70 dark:bg-gold-700/60" />
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gold-50 dark:bg-gold-950/40 border border-gold-300/80 dark:border-gold-700/60">
        <Coffee size={12} className="text-gold-600 dark:text-gold-400" />
        Mid-Session Recess
      </span>
      <div className="h-px flex-1 bg-gold-300/70 dark:bg-gold-700/60" />
    </div>
  );
}
