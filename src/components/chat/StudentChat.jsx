import React, { useEffect, useState } from "react";
import {
  collection,
  doc,
  getDoc,
  setDoc,
  addDoc,
  query,
  orderBy,
  onSnapshot,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import { MessageCircle, ShieldAlert, Clock } from "lucide-react";
import { db } from "../../firebase";
import ChatWindow from "./ChatWindow";
import { useNotifications } from "../../contexts/NotificationContext";
import { PageHeader, StatusBadge } from "../ui";

const DAILY_MESSAGE_LIMIT = 5;

export default function StudentChat({ profile }) {
  const [messages, setMessages] = useState([]);
  const [ready, setReady] = useState(false);
  const { pushToast } = useNotifications();
  const threadId = profile.uid;

  useEffect(() => {
    const threadRef = doc(db, "chat_threads", threadId);
    let active = true;

    const initThread = async () => {
      try {
        const existing = await getDoc(threadRef);
        const payload = {
          studentUid: profile.uid,
          studentName: profile.name,
          class: profile.classAssigned,
          rollNo: profile.rollNo,
          unreadForStudent: 0,
        };
        if (!existing.exists()) {
          payload.createdAt = serverTimestamp();
        }
        await setDoc(threadRef, payload, { merge: true });
      } catch (err) {
        console.warn("Thread sync warning:", err?.message);
      } finally {
        if (active) setReady(true);
      }
    };

    initThread();

    const q = query(
      collection(db, "chat_threads", threadId, "messages"),
      orderBy("timestamp", "asc")
    );
    const unsub = onSnapshot(
      q,
      (snap) => setMessages(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error("Chat message listener error:", err)
    );
    return () => {
      active = false;
      unsub();
    };
  }, [threadId, profile.uid, profile.name, profile.classAssigned, profile.rollNo]);

  // Calculate messages sent by student today
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const studentMessagesToday = messages.filter((m) => {
    if (m.senderRole !== "student") return false;
    if (!m.timestamp) return true;
    const sentDate =
      typeof m.timestamp.toDate === "function"
        ? m.timestamp.toDate()
        : new Date(m.timestamp);
    return sentDate >= todayStart;
  });

  const messagesRemaining = Math.max(
    0,
    DAILY_MESSAGE_LIMIT - studentMessagesToday.length
  );
  const isLimitReached = studentMessagesToday.length >= DAILY_MESSAGE_LIMIT;

  const send = async (text) => {
    if (isLimitReached) {
      pushToast(
        "Daily Limit Reached",
        "You can only send up to 5 messages per day to prevent spam.",
        "error"
      );
      return;
    }

    try {
      await addDoc(collection(db, "chat_threads", threadId, "messages"), {
        text,
        senderUid: profile.uid,
        senderRole: "student",
        senderName: profile.name,
        timestamp: serverTimestamp(),
      });

      await updateDoc(doc(db, "chat_threads", threadId), {
        lastMessage: text,
        lastMessageAt: serverTimestamp(),
      });
    } catch (err) {
      console.error(err);
      pushToast("Message not sent", "Check your connection and try again.", "error");
    }
  };

  const formattedClassName = profile.classAssigned?.startsWith("Class")
    ? profile.classAssigned
    : `Class ${profile.classAssigned}`;

  return (
    <div className="space-y-5 animate-in fade-in pb-12">
      <PageHeader
        title={`${formattedClassName} Comm-Link`}
        subtitle="Direct private channel between student/parent and your homeroom teacher."
        badge={
          <StatusBadge tone="emerald" dot>
            Online
          </StatusBadge>
        }
        actions={
          <StatusBadge
            tone={isLimitReached ? "rose" : "indigo"}
            icon={Clock}
            size="md"
          >
            <span className="tabular-nums">
              {isLimitReached
                ? "0 of 5 messages left today"
                : `${messagesRemaining} of ${DAILY_MESSAGE_LIMIT} messages left today`}
            </span>
          </StatusBadge>
        }
      />

      <div className="surface-card flex flex-col h-[68vh] min-h-[440px] overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-850/60 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <MessageCircle size={16} />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white leading-tight">
                Homeroom Teacher Channel
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                Roll No. {profile.rollNo || "—"} • {formattedClassName}
              </p>
            </div>
          </div>
        </div>

        {isLimitReached && (
          <div className="bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900/60 px-5 py-2.5 flex items-center gap-2 text-xs font-medium text-amber-900 dark:text-amber-200 shrink-0">
            <ShieldAlert size={15} className="text-amber-600 dark:text-amber-400 shrink-0" />
            <span>
              Daily communication limit reached (5/5 messages). Your quota resets at midnight.
            </span>
          </div>
        )}

        <ChatWindow
          messages={messages}
          currentUid={profile.uid}
          onSend={send}
          disabled={!ready || isLimitReached}
          placeholder={
            isLimitReached
              ? "Daily quota exhausted. Resets at midnight..."
              : "Type your message to the class teacher..."
          }
        />
      </div>
    </div>
  );
}
