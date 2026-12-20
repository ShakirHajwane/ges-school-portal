// C:\SchoolKEM\src\contexts\NotificationContext.jsx
import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from "react";
import {
  collection, query, where, orderBy, limit, onSnapshot,
  writeBatch, doc, getDocs,
} from "firebase/firestore";
import { db } from "../firebase";
import { useAuth } from "./AuthContext";

const NotificationContext = createContext(null);

const BELL_PAGE_SIZE = 50;
const TOAST_LIFETIME_MS = 6000;

/**
 * Plays a gentle two-tone notification chime using the Web Audio API
 * (requires no external audio files).
 */
function playNotificationChime(isUrgentOrProxy = false) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";

    // Higher pitch double-chime for proxy assignments / urgent alerts
    osc.frequency.setValueAtTime(isUrgentOrProxy ? 587.33 : 523.25, now); // D5 or C5
    osc.frequency.setValueAtTime(isUrgentOrProxy ? 880.0 : 659.25, now + 0.12); // A5 or E5

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.4);
  } catch {
    // Ignore if browser autoplay policy blocks audio before user interaction
  }
}

/**
 * Dispatches a native OS / Browser Push Notification (works even when tab is in background).
 */
function triggerNativePushNotification(title, message, id, type) {
  try {
    if (!("Notification" in window)) return;
    if (window.Notification.permission === "granted") {
      const n = new window.Notification(title || "G.E.S. Portal Alert", {
        body: message || "",
        icon: "/image_fb2539.png",
        badge: "/image_fb2539.png",
        tag: id || `ges-notif-${Date.now()}`,
        renotify: type === "proxy_assigned" || type === "urgent",
        vibrate: [200, 100, 200],
      });
      n.onclick = () => {
        window.focus();
        n.close();
      };
    }
  } catch (err) {
    console.warn("Native push notification warning:", err);
  }
}

export function NotificationProvider({ children }) {
  const { firebaseUser, isAuthenticated } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [toasts, setToasts] = useState([]);
  const [pushPermission, setPushPermission] = useState(() => {
    return typeof window !== "undefined" && "Notification" in window
      ? window.Notification.permission
      : "default";
  });

  const isInitialSnapshot = useRef(true);
  const alertedProxyIdsRef = useRef(new Set());

  const requestPushPermission = useCallback(async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return "denied";
    try {
      const perm = await window.Notification.requestPermission();
      setPushPermission(perm);
      return perm;
    } catch {
      return "default";
    }
  }, []);

  // Automatically request native push permission on first authenticated interaction
  useEffect(() => {
    if (!isAuthenticated) return;
    if (typeof window !== "undefined" && "Notification" in window && window.Notification.permission === "default") {
      const handleFirstInteraction = () => {
        requestPushPermission();
        window.removeEventListener("click", handleFirstInteraction);
      };
      window.addEventListener("click", handleFirstInteraction, { once: true });
      return () => window.removeEventListener("click", handleFirstInteraction);
    }
  }, [isAuthenticated, requestPushPermission]);

  const pushToast = useCallback((title, message, type = "info") => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, title, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, TOAST_LIFETIME_MS);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    isInitialSnapshot.current = true;
    if (!isAuthenticated || !firebaseUser) {
      setNotifications([]);
      return;
    }

    const q = query(
      collection(db, "notices"),
      where("recipientId", "==", firebaseUser.uid),
      orderBy("timestamp", "desc"),
      limit(BELL_PAGE_SIZE)
    );

    const unsub = onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setNotifications(list);

      if (isInitialSnapshot.current) {
        isInitialSnapshot.current = false;

        // CATCH-UP PUSH: If a teacher logs in and has an UNREAD proxy assignment from today,
        // fire an immediate push alert so they know right away!
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);

        list.forEach((n) => {
          if (n.type === "proxy_assigned" && !n.read && !alertedProxyIdsRef.current.has(n.id)) {
            const tsDate = typeof n.timestamp?.toDate === "function" ? n.timestamp.toDate() : new Date();
            if (tsDate >= todayStart) {
              alertedProxyIdsRef.current.add(n.id);
              pushToast(n.title, n.message, "info");
              playNotificationChime(true);
              triggerNativePushNotification(n.title, n.message, n.id, n.type);
            }
          }
        });
        return;
      }

      snap.docChanges().forEach((change) => {
        if (change.type === "added") {
          const n = { id: change.doc.id, ...change.doc.data() };
          if (alertedProxyIdsRef.current.has(n.id)) return;
          alertedProxyIdsRef.current.add(n.id);

          const isProxyOrUrgent = n.type === "proxy_assigned" || n.type === "urgent" || n.type === "complaint";
          pushToast(n.title, n.message, notifTypeToToastType(n.type));
          playNotificationChime(isProxyOrUrgent);
          triggerNativePushNotification(n.title, n.message, n.id, n.type);
        }
      });
    });

    return unsub;
  }, [isAuthenticated, firebaseUser, pushToast]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const markAllRead = useCallback(async () => {
    const unread = notifications.filter((n) => !n.read);
    if (unread.length === 0) return;
    try {
      const batch = writeBatch(db);
      unread.forEach((n) => batch.update(doc(db, "notices", n.id), { read: true }));
      await batch.commit();
    } catch (err) {
      console.error("Failed to mark all as read:", err);
    }
  }, [notifications]);

  const clearOne = useCallback(async (id) => {
    try {
      setNotifications((prev) => prev.filter((n) => n.id !== id));
      const batch = writeBatch(db);
      batch.delete(doc(db, "notices", id));
      await batch.commit();
    } catch (err) {
      console.error("Failed to delete notification. Check Firestore rules.", err);
    }
  }, []);

  const clearAll = useCallback(async () => {
    if (!firebaseUser) return;
    try {
      setNotifications([]);
      const fullQuery = query(collection(db, "notices"), where("recipientId", "==", firebaseUser.uid));
      const snap = await getDocs(fullQuery);
      const docs = snap.docs;
      for (let i = 0; i < docs.length; i += 400) {
        const batch = writeBatch(db);
        docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    } catch (err) {
      console.error("Failed to clear notifications. Check Firestore rules.", err);
    }
  }, [firebaseUser]);

  const value = {
    notifications,
    unreadCount,
    markAllRead,
    clearOne,
    clearAll,
    toasts,
    pushToast,
    dismissToast,
    pushPermission,
    requestPushPermission,
  };

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

function notifTypeToToastType(type) {
  if (type === "attendance_absent" || type === "defaulter" || type === "complaint" || type === "urgent") return "error";
  if (type === "attendance_present" || type === "fee") return "success";
  return "info";
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error("useNotifications must be used within NotificationProvider");
  return ctx;
}