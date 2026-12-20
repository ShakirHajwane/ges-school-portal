// C:\SchoolKEM\src\lib\proxyEngine.js
import {
  collection,
  doc,
  getDocs,
  getDoc,
  updateDoc,
  query,
  where,
  writeBatch,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../firebase";
import {
  DEFAULT_CLASS_TIMETABLES,
  TIMETABLE_CLASSES,
  PERIOD_NUMBERS,
} from "./timetableData";

/**
 * Checks if a timetable slot string represents a free/empty period.
 * Handles corrupted UTF-8 em-dashes ("â€”") as well as standard dashes ("—", "-").
 */
export function isFreeSlot(val) {
  if (!val) return true;
  const s = String(val).trim();
  return s === "" || s === "—" || s === "-" || s === "â€”" || s.toLowerCase() === "free";
}

/**
 * Normalizes subject names so timetable abbreviations ("Eng", "Sci-1", "Maths-2", "E.V.S.-I")
 * match teacher allocations ("English", "Science", "Maths", "E.V.S.") accurately.
 */
export function normalizeSubjectKey(sub = "") {
  if (isFreeSlot(sub)) return "";
  const s = String(sub).toLowerCase().trim();
  if (s === "eng" || s === "english") return "english";
  if (s.startsWith("math")) return "maths";
  if (s.startsWith("sci")) return "science";
  if (s.startsWith("e.v.s") || s === "evs") return "evs";
  if (s.includes("history") || s.includes("civics") || s.includes("s.s.-i")) return "history";
  if (s.includes("geography") || s.includes("s.s.-ii")) return "geography";
  if (s.startsWith("art")) return "art";
  if (s.includes("i.t") || s.includes("computer") || s.includes("information technology")) return "it";
  if (s.includes("p.e") || s.includes("physical") || s === "m.p.t." || s === "m.p.") return "pe";
  if (s.includes("urdu")) return "urdu";
  if (s.includes("hindi")) return "hindi";
  if (s.includes("marathi")) return "marathi";
  if (s.includes("islamic")) return "islamic";
  if (s.includes("robotics")) return "robotics";
  if (s.includes("library")) return "library";
  if (s.includes("v.e")) return "ve";
  return s;
}

export function subjectsMatch(subA, subB) {
  const normA = normalizeSubjectKey(subA);
  const normB = normalizeSubjectKey(subB);
  if (!normA || !normB) return false;
  return normA === normB;
}

/**
 * Returns local YYYY-MM-DD string.
 */
export function getLocalDateStr(dateObj = new Date()) {
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, "0");
  const day = String(dateObj.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Returns the weekday name ("Monday" .. "Saturday", or "Sunday") for a YYYY-MM-DD date string.
 */
export function getDayNameFromDateStr(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dateObj = new Date(y, m - 1, d, 12, 0, 0);
  return dateObj.toLocaleDateString("en-US", { weekday: "long" });
}

/**
 * Loads the active school timetable map (merges custom Firestore `class_timetables`
 * over `DEFAULT_CLASS_TIMETABLES`).
 */
export async function loadActiveTimetables() {
  const merged = JSON.parse(JSON.stringify(DEFAULT_CLASS_TIMETABLES));
  try {
    const snap = await getDocs(collection(db, "class_timetables"));
    snap.forEach((d) => {
      const data = d.data();
      if (data && data.schedule) {
        merged[d.id] = { ...(merged[d.id] || {}), ...data.schedule };
      } else if (data) {
        merged[d.id] = { ...(merged[d.id] || {}), ...data };
      }
    });
  } catch (err) {
    console.warn("Using default class timetables:", err.message);
  }
  return merged;
}

/**
 * Builds a complete deterministic daily schedule index for all teachers on a given dayName.
 * Returns:
 *  - teacherBusyMap: Map<teacherUid, Map<periodNumber, { className, subject }>>
 *  - slotOwnerMap: Map<`${className}__${periodNumber}`, { teacherUid, teacherName, subject, className, periodNumber }>
 */
export function buildDailyScheduleIndex(teachers, timetables, dayName) {
  const teacherBusyMap = new Map();
  const slotOwnerMap = new Map();

  // Sort teachers deterministically by UID so slot matching is 100% consistent
  const sortedTeachers = [...teachers].sort((a, b) => a.uid.localeCompare(b.uid));

  sortedTeachers.forEach((t) => {
    teacherBusyMap.set(t.uid, new Map());
  });

  if (dayName === "Sunday") {
    return { teacherBusyMap, slotOwnerMap };
  }

  for (const className of TIMETABLE_CLASSES) {
    const daySchedule = timetables[className]?.[dayName] || [];

    PERIOD_NUMBERS.forEach((periodNum, idx) => {
      const rawSubject = daySchedule[idx];
      if (isFreeSlot(rawSubject)) return;

      // 1. Find teacher explicitly allocated to (className, rawSubject)
      let matchedTeacher = sortedTeachers.find(
        (t) =>
          Array.isArray(t.teachingAssignments) &&
          t.teachingAssignments.some(
            (a) => a.class === className && subjectsMatch(a.subject, rawSubject)
          )
      );

      // 2. Fallback: If Period 1 and no explicit subject teacher is mapped, assign to Homeroom teacher
      if (!matchedTeacher && periodNum === 1) {
        matchedTeacher = sortedTeachers.find((t) => t.classAssigned === className);
      }

      if (matchedTeacher) {
        const busyPeriods = teacherBusyMap.get(matchedTeacher.uid) || new Map();
        if (!busyPeriods.has(periodNum)) {
          busyPeriods.set(periodNum, { className, subject: rawSubject });
          teacherBusyMap.set(matchedTeacher.uid, busyPeriods);
        }

        slotOwnerMap.set(`${className}__${periodNum}`, {
          teacherUid: matchedTeacher.uid,
          teacherName: matchedTeacher.name || "Faculty",
          subject: rawSubject,
          className,
          periodNumber: periodNum,
        });
      }
    });
  }

  return { teacherBusyMap, slotOwnerMap };
}

/**
 * Pure, 100% deterministic calculation of substitute candidates for a specific slot.
 * Strictly prioritizes:
 *  1. Teacher is Present/Late today (not Absent and not Checked Out)
 *  2. Teacher is 100% FREE in `periodNumber` (no regular class & no other proxy in that period)
 *  3. LOWEST Total Daily Load (`regularLecturesToday + proxiesAssignedToday`)
 *  4. LOWEST Proxies Assigned Today (`proxiesAssignedToday`)
 *  5. Subject Specialist Match (`teachesExactSubject`)
 *  6. Class Familiarity (`teachesTargetClass`)
 *  7. Roaming Teacher status (`isRoamingSpecialist`)
 *  8. Deterministic alphabetical tie-breaker (`name`, then `uid`)
 */
export function rankSubstituteCandidates({
  absentTeacherUid,
  className,
  periodNumber,
  subject,
  teachers,
  unavailableUidSet,
  teacherBusyMap,
  existingProxiesToday,
}) {
  const candidates = [];

  for (const teacher of teachers) {
    if (teacher.uid === absentTeacherUid) continue;
    if (unavailableUidSet.has(teacher.uid)) continue;
    if (teacher.status === "pending" || teacher.active === false) continue;

    const busyPeriods = teacherBusyMap.get(teacher.uid) || new Map();

    // 1. Must not have a regular scheduled lecture in this period
    if (busyPeriods.has(Number(periodNumber))) continue;

    // 2. Must not already be assigned another proxy in this exact period
    const hasProxyInSamePeriod = existingProxiesToday.some(
      (p) =>
        p.proxyTeacherUid === teacher.uid &&
        Number(p.periodNumber) === Number(periodNumber) &&
        p.status !== "Cancelled"
    );
    if (hasProxyInSamePeriod) continue;

    // Exact Daily Load Calculation
    const regularLecturesToday = busyPeriods.size;
    const proxiesAssignedToday = existingProxiesToday.filter(
      (p) => p.proxyTeacherUid === teacher.uid && p.status !== "Cancelled"
    ).length;
    const totalLoadToday = regularLecturesToday + proxiesAssignedToday;

    const allocations = Array.isArray(teacher.teachingAssignments)
      ? teacher.teachingAssignments
      : [];

    const teachesExactSubject = allocations.some((a) =>
      subjectsMatch(a.subject, subject)
    );
    const teachesTargetClass =
      teacher.classAssigned === className ||
      allocations.some((a) => a.class === className);
    const isRoamingSpecialist =
      !teacher.classAssigned || teacher.classAssigned === "None";

    // Build human-readable mathematical explanation
    const reasons = [
      `Load: ${totalLoadToday} (${regularLecturesToday} reg + ${proxiesAssignedToday} proxy)`,
      `Free in P${periodNumber}`,
    ];
    if (teachesExactSubject) reasons.push(`Teaches ${subject}`);
    else if (teachesTargetClass) reasons.push(`Teaches ${className}`);

    candidates.push({
      uid: teacher.uid,
      name: teacher.name || "Faculty Member",
      classAssigned: teacher.classAssigned || "None",
      teachesExactSubject,
      teachesTargetClass,
      isRoamingSpecialist,
      regularLecturesToday,
      proxiesAssignedToday,
      totalLoadToday,
      matchReason: reasons.join(" • "),
    });
  }

  // PURE DETERMINISTIC SORTING:
  // Priority 1: Lowest Total Daily Load (Regular + Proxies)
  // Priority 2: Lowest Proxies Assigned Today
  // Priority 3: Subject Specialist Match
  // Priority 4: Teaches Target Class
  // Priority 5: Roaming Teacher over Homeroom Teacher
  // Priority 6: Alphabetical Name & UID (Zero Randomness)
  candidates.sort((a, b) => {
    if (a.totalLoadToday !== b.totalLoadToday) {
      return a.totalLoadToday - b.totalLoadToday;
    }
    if (a.proxiesAssignedToday !== b.proxiesAssignedToday) {
      return a.proxiesAssignedToday - b.proxiesAssignedToday;
    }
    if (a.teachesExactSubject !== b.teachesExactSubject) {
      return a.teachesExactSubject ? -1 : 1;
    }
    if (a.teachesTargetClass !== b.teachesTargetClass) {
      return a.teachesTargetClass ? -1 : 1;
    }
    if (a.isRoamingSpecialist !== b.isRoamingSpecialist) {
      return a.isRoamingSpecialist ? -1 : 1;
    }
    const nameCmp = a.name.localeCompare(b.name);
    if (nameCmp !== 0) return nameCmp;
    return a.uid.localeCompare(b.uid);
  });

  return candidates;
}

/**
 * Admin-triggered function that reads the reconciled attendance from the Admin Oversight view,
 * identifies every absent teacher, and deterministically calculates & saves proxies for the day.
 *
 * - Never randomly refreshes or changes an already-assigned valid proxy.
 * - Automatically revokes proxies if an absent teacher later punched in.
 * - Reassigns a proxy if the previously assigned substitute teacher themselves became absent.
 */
export async function syncAdminDailyProxies({
  dateStr = getLocalDateStr(),
  reconciledAttendance = [],
  teachers = [],
  adminName = "Administration",
}) {
  const dayName = getDayNameFromDateStr(dateStr);
  if (dayName === "Sunday") {
    return {
      absentTeacherCount: 0,
      assignedCount: 0,
      unassignedCount: 0,
      keptCount: 0,
      revokedCount: 0,
    };
  }

  const [proxySnap, timetables] = await Promise.all([
    getDocs(
      query(collection(db, "proxy_assignments"), where("dateStr", "==", dateStr))
    ),
    loadActiveTimetables(),
  ]);

  const existingProxiesToday = proxySnap.docs.map((d) => ({
    id: d.id,
    ...d.data(),
  }));

  // 1. Determine Absent Teachers vs Present/Available Teachers from Admin Reconciled Attendance
  const absentTeachers = [];
  const unavailableUidSet = new Set();

  reconciledAttendance.forEach((row) => {
    if (row.status === "Absent") {
      absentTeachers.push(row);
      unavailableUidSet.add(row.teacherUid);
    } else if (row.status === "Pending") {
      // Hasn't punched in yet before 8:30 AM cutoff — don't assign them as a substitute until they punch in
      unavailableUidSet.add(row.teacherUid);
    } else if (row.checkOutTime && row.checkOutTime !== "—" && row.checkOutTime !== "â€”") {
      // Already checked out for the day
      unavailableUidSet.add(row.teacherUid);
    }
  });

  const absentUidSet = new Set(absentTeachers.map((r) => r.teacherUid));

  const batch = writeBatch(db);
  let batchOps = 0;
  let revokedCount = 0;

  // 2. Revoke any existing proxies for teachers who are NO LONGER Absent (e.g. punched in late or corrected by Admin)
  const activeProxiesToday = [];
  for (const prox of existingProxiesToday) {
    if (!absentUidSet.has(prox.absentTeacherUid) && prox.status !== "Completed") {
      batch.delete(doc(db, "proxy_assignments", prox.id));
      batchOps++;
      revokedCount++;

      if (prox.proxyTeacherUid) {
        batch.set(doc(collection(db, "notices")), {
          recipientId: prox.proxyTeacherUid,
          recipientClass: prox.className,
          title: `Proxy Stood Down: ${prox.className} (Lecture ${prox.periodNumber})`,
          message: `${prox.absentTeacherName} is now marked present. Your substitute duty for ${prox.className} (Period ${prox.periodNumber}) has been cancelled.`,
          type: "info",
          read: false,
          timestamp: serverTimestamp(),
        });
        batchOps++;
      }
    } else {
      activeProxiesToday.push(prox);
    }
  }

  // 3. Build daily schedule index for all teachers
  const { teacherBusyMap, slotOwnerMap } = buildDailyScheduleIndex(
    teachers,
    timetables,
    dayName
  );

  // Sort absent teachers deterministically
  absentTeachers.sort((a, b) => a.teacherUid.localeCompare(b.teacherUid));

  let assignedCount = 0;
  let unassignedCount = 0;
  let keptCount = 0;

  for (const absentRow of absentTeachers) {
    const absentUid = absentRow.teacherUid;
    const absentTeacherObj = teachers.find((t) => t.uid === absentUid) || {
      uid: absentUid,
      name: absentRow.teacherName,
      classAssigned: absentRow.classAssigned || "None",
      teachingAssignments: [],
    };

    // Find all timetable slots owned by this absent teacher today
    const teacherSlots = [];
    slotOwnerMap.forEach((slot) => {
      if (slot.teacherUid === absentUid) {
        teacherSlots.push(slot);
      }
    });

    // Fallback: If Homeroom Teacher has no explicit subject slots mapped, cover Period 1 for Homeroom/Attendance
    if (
      teacherSlots.length === 0 &&
      absentTeacherObj.classAssigned &&
      absentTeacherObj.classAssigned !== "None"
    ) {
      const homeClass = absentTeacherObj.classAssigned;
      const p1Raw = timetables[homeClass]?.[dayName]?.[0];
      const p1Sub = !isFreeSlot(p1Raw) ? p1Raw : "Homeroom & Roll Call";
      teacherSlots.push({
        teacherUid: absentUid,
        teacherName: absentTeacherObj.name,
        className: homeClass,
        periodNumber: 1,
        subject: p1Sub,
      });
    }

    teacherSlots.sort((a, b) => a.periodNumber - b.periodNumber);

    for (const slot of teacherSlots) {
      const cleanClass = slot.className.replace(/[^a-zA-Z0-9]/g, "");
      const proxyDocId = `${dateStr}_${cleanClass}_P${slot.periodNumber}`;

      const existing = activeProxiesToday.find((p) => p.id === proxyDocId);

      // CERTAINTY LOCK: If this slot already has a valid assigned substitute who is still present today,
      // DO NOT reshuffle or overwrite them!
      if (
        existing &&
        existing.status === "Assigned" &&
        existing.proxyTeacherUid &&
        !unavailableUidSet.has(existing.proxyTeacherUid)
      ) {
        keptCount++;
        continue;
      }

      // Otherwise, run pure deterministic calculation
      const candidates = rankSubstituteCandidates({
        absentTeacherUid: absentUid,
        className: slot.className,
        periodNumber: slot.periodNumber,
        subject: slot.subject,
        teachers,
        unavailableUidSet,
        teacherBusyMap,
        existingProxiesToday: activeProxiesToday,
      });

      const chosen = candidates[0] || null;

      const payload = {
        dateStr,
        dayName,
        className: slot.className,
        periodNumber: slot.periodNumber,
        periodLabel: `Lecture ${slot.periodNumber}`,
        subject: slot.subject,
        absentTeacherUid: absentUid,
        absentTeacherName: absentTeacherObj.name || absentRow.teacherName,
        proxyTeacherUid: chosen ? chosen.uid : null,
        proxyTeacherName: chosen ? chosen.name : "Unassigned (No Free Staff)",
        matchReason: chosen
          ? chosen.matchReason
          : "No free present teacher available in this period",
        teachesExactSubject: chosen ? chosen.teachesExactSubject : false,
        teacherLoadSnapshot: chosen
          ? {
              regularToday: chosen.regularLecturesToday,
              proxiesToday: chosen.proxiesAssignedToday + 1,
              totalToday: chosen.totalLoadToday + 1,
            }
          : null,
        status: chosen ? "Assigned" : "Unassigned",
        autoGenerated: true,
        triggeredBy: adminName,
        updatedAt: serverTimestamp(),
        timestamp: serverTimestamp(),
      };

      batch.set(doc(db, "proxy_assignments", proxyDocId), payload, {
        merge: true,
      });
      batchOps++;

      // Update in-memory array immediately so the next period's calculation reflects this new +1 proxy load!
      const idx = activeProxiesToday.findIndex((p) => p.id === proxyDocId);
      if (idx >= 0) {
        activeProxiesToday[idx] = { id: proxyDocId, ...payload };
      } else {
        activeProxiesToday.push({ id: proxyDocId, ...payload });
      }

      if (chosen) {
        assignedCount++;
        batch.set(doc(collection(db, "notices")), {
          recipientId: chosen.uid,
          recipientClass: slot.className,
          title: `Proxy Duty Assigned: ${slot.className} (Lecture ${slot.periodNumber})`,
          message: `You have been assigned to cover ${slot.subject} in ${slot.className} (Period ${slot.periodNumber}) for ${absentTeacherObj.name}. [${chosen.matchReason}]`,
          type: "proxy_assigned",
          read: false,
          timestamp: serverTimestamp(),
        });
        batchOps++;
      } else {
        unassignedCount++;
      }
    }
  }

  if (batchOps > 0) {
    await batch.commit();
  }

  return {
    absentTeacherCount: absentTeachers.length,
    assignedCount,
    unassignedCount,
    keptCount,
    revokedCount,
  };
}

/**
 * Allows the Admin to manually edit/reassign a proxy slot to any teacher they choose.
 */
export async function manualReassignProxy({
  proxyId,
  newTeacherUid,
  newTeacherName,
  loadSnapshot = null,
  matchReason = "Manually assigned by Administrator",
}) {
  const proxyRef = doc(db, "proxy_assignments", proxyId);
  const snap = await getDoc(proxyRef);
  if (!snap.exists()) throw new Error("Proxy record not found.");

  const data = snap.data();
  const previousUid = data.proxyTeacherUid;

  // No-op if same teacher selected
  if (previousUid === newTeacherUid) return;

  await updateDoc(proxyRef, {
    proxyTeacherUid: newTeacherUid,
    proxyTeacherName: newTeacherName,
    teacherLoadSnapshot: loadSnapshot,
    matchReason,
    status: "Assigned",
    autoGenerated: false,
    updatedAt: serverTimestamp(),
  });

  const batch = writeBatch(db);

  if (newTeacherUid) {
    batch.set(doc(collection(db, "notices")), {
      recipientId: newTeacherUid,
      recipientClass: data.className,
      title: `Proxy Assigned: ${data.className} (Lecture ${data.periodNumber})`,
      message: `Administration assigned you to cover ${data.subject} in ${data.className} (Period ${data.periodNumber}) for ${data.absentTeacherName}.`,
      type: "proxy_assigned",
      read: false,
      timestamp: serverTimestamp(),
    });
  }

  if (previousUid && previousUid !== newTeacherUid) {
    batch.set(doc(collection(db, "notices")), {
      recipientId: previousUid,
      recipientClass: data.className,
      title: `Proxy Reassigned: ${data.className} (Lecture ${data.periodNumber})`,
      message: `Your proxy duty for ${data.className} (Period ${data.periodNumber}) has been reassigned to ${newTeacherName}.`,
      type: "info",
      read: false,
      timestamp: serverTimestamp(),
    });
  }

  await batch.commit();
}