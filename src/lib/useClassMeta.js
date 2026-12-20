import { useEffect, useState } from "react";
import { collection, query, where, onSnapshot } from "firebase/firestore";
import { db } from "../firebase";

export function useClassMeta(classId) {
  const [meta, setMeta] = useState({ strength: 0, loading: true });

  useEffect(() => {
    if (!classId) return;
    
    // Dynamically calculate class strength based on the highest roll number onboarded!
    const q = query(collection(db, "student_profiles"), where("classAssigned", "==", classId));
    const unsub = onSnapshot(q, (snap) => {
      let maxRoll = 0;
      snap.forEach(doc => {
        const roll = Number(doc.data().rollNo);
        if (roll && roll > maxRoll) {
          maxRoll = roll;
        }
      });
      
      setMeta({
        strength: maxRoll,
        loading: false,
      });
    });

    return unsub;
  }, [classId]);

  return meta;
}

export function rollNumbersFor(strength) {
  return Array.from({ length: strength || 0 }, (_, i) => i + 1);
}