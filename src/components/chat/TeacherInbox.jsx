import React, { useEffect, useState } from "react";
import {
  collection,
  query,
  where,
  orderBy,
  onSnapshot,
  addDoc,
  serverTimestamp,
  updateDoc,
  doc,
} from "firebase/firestore";
import { MessageCircle, ArrowLeft, UserSquare2, Search, X } from "lucide-react";
import { db } from "../../firebase";
import ChatWindow from "./ChatWindow";
import { useNotifications } from "../../contexts/NotificationContext";
import { formatRelativeTime, formatClassName, initials } from "../../lib/format";
import { PageHeader, StatusBadge, EmptyState, SkeletonCard } from "../ui";

export default function TeacherInbox({ profile }) {
  const [threads, setThreads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeThreadId, setActiveThreadId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [threadSearch, setThreadSearch] = useState("");
  const { pushToast } = useNotifications();

  useEffect(() => {
    const q = query(
      collection(db, "chat_threads"),
      where("class", "==", profile.classAssigned),
      orderBy("lastMessageAt", "desc")
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setThreads(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setLoading(false);
      },
      (err) => {
        console.error("Threads listener error:", err);
        setLoading(false);
      }
    );
    return unsub;
  }, [profile.classAssigned]);

  useEffect(() => {
    if (!activeThreadId) return;
    updateDoc(doc(db, "chat_threads", activeThreadId), { unreadForStaff: 0 }).catch(() => {});
    const q = query(
      collection(db, "chat_threads", activeThreadId, "messages"),
      orderBy("timestamp", "asc")
    );
    const unsub = onSnapshot(q, (snap) =>
      setMessages(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
    );
    return unsub;
  }, [activeThreadId]);

  const send = async (text) => {
    try {
      await addDoc(collection(db, "chat_threads", activeThreadId, "messages"), {
        text,
        senderUid: profile.uid,
        senderRole: "staff",
        senderName: profile.name,
        timestamp: serverTimestamp(),
      });

      await updateDoc(doc(db, "chat_threads", activeThreadId), {
        lastMessage: text,
        lastMessageAt: serverTimestamp(),
      });
    } catch {
      pushToast("Message not sent", "Check your connection and try again.", "error");
    }
  };

  const activeThread = threads.find((t) => t.id === activeThreadId);
  const totalUnread = threads.reduce((sum, t) => sum + (t.unreadForStaff || 0), 0);

  const filteredThreads = threads.filter((t) => {
    const q = threadSearch.toLowerCase().trim();
    if (!q) return true;
    return (
      (t.studentName || "").toLowerCase().includes(q) ||
      String(t.rollNo || "").includes(q)
    );
  });

  return (
    <div className="space-y-5 animate-in fade-in pb-12">
      <PageHeader
        title="Parent Messages"
        subtitle={`Direct homeroom communication threads for ${formatClassName(profile.classAssigned)}.`}
        badge={
          <StatusBadge tone={totalUnread > 0 ? "rose" : "indigo"} dot>
            <span className="tabular-nums">
              {totalUnread > 0 ? `${totalUnread} Unread` : `${threads.length} Threads`}
            </span>
          </StatusBadge>
        }
      />

      {/* Two-Pane Inbox */}
      <div className="surface-card flex h-[70vh] min-h-[480px] overflow-hidden">
        {/* Thread List Pane */}
        <div
          className={`w-full sm:w-80 border-r border-slate-200 dark:border-slate-800 flex-col shrink-0 bg-slate-50/40 dark:bg-slate-900 ${
            activeThreadId ? "hidden sm:flex" : "flex"
          }`}
        >
          <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5 shrink-0">
            <div className="flex items-center justify-between">
              <span className="card-label flex items-center gap-1.5">
                <MessageCircle size={12} className="text-indigo-500" />
                {formatClassName(profile.classAssigned)}
              </span>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                {threads.length} total
              </span>
            </div>

            <div className="relative">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                type="text"
                value={threadSearch}
                onChange={(e) => setThreadSearch(e.target.value)}
                placeholder="Filter student or roll..."
                aria-label="Filter parent message threads"
                className="control-input h-9 pl-8 pr-7 text-xs"
              />
              {threadSearch && (
                <button
                  type="button"
                  onClick={() => setThreadSearch("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  aria-label="Clear thread filter"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto scroll-thin divide-y divide-slate-100 dark:divide-slate-800/80">
            {loading ? (
              <div className="p-4 space-y-3">
                {Array.from({ length: 4 }).map((_, i) => (
                  <SkeletonCard key={i} lines={1} hasIcon={false} />
                ))}
              </div>
            ) : filteredThreads.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  compact
                  icon={MessageCircle}
                  title={threads.length === 0 ? "No conversations yet" : "No matching threads"}
                  description={
                    threads.length === 0
                      ? "Threads appear here once a parent sends a message."
                      : "Try adjusting your search query."
                  }
                />
              </div>
            ) : (
              filteredThreads.map((t) => {
                const isSelected = activeThreadId === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveThreadId(t.id)}
                    className={`w-full text-left p-4 flex items-center gap-3 min-h-[64px] transition-colors border-l-[3px] ${
                      isSelected
                        ? "bg-indigo-50/80 dark:bg-indigo-950/40 border-l-indigo-600 dark:border-l-indigo-400"
                        : "border-l-transparent hover:bg-white dark:hover:bg-slate-800/50"
                    }`}
                  >
                    <div className="w-10 h-10 rounded-full bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 flex items-center justify-center shrink-0 text-xs font-semibold border border-indigo-200/70 dark:border-indigo-800/60">
                      {initials(t.studentName) || <UserSquare2 size={16} />}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                          {t.studentName}{" "}
                          <span className="text-xs font-normal text-slate-500 dark:text-slate-400 tabular-nums">
                            • Roll {t.rollNo}
                          </span>
                        </h4>
                        {t.lastMessageAt && (
                          <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 shrink-0 tabular-nums">
                            {formatRelativeTime(t.lastMessageAt)}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {t.lastMessage || "No messages yet"}
                      </p>
                    </div>

                    {t.unreadForStaff > 0 && (
                      <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-600 text-white text-[11px] font-semibold flex items-center justify-center shrink-0 tabular-nums">
                        {t.unreadForStaff > 9 ? "9+" : t.unreadForStaff}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Active Conversation Pane */}
        <div className={`flex-1 flex-col min-w-0 ${activeThreadId ? "flex" : "hidden sm:flex"}`}>
          {activeThreadId ? (
            <>
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setActiveThreadId(null)}
                    className="sm:hidden btn-secondary h-11 px-3 shrink-0"
                    aria-label="Back to threads"
                  >
                    <ArrowLeft size={16} /> Back
                  </button>
                  <div className="w-9 h-9 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-semibold text-xs shrink-0 border border-indigo-200/70 dark:border-indigo-800/60">
                    {initials(activeThread?.studentName) || <UserSquare2 size={16} />}
                  </div>
                  <div className="min-w-0">
                    <h4 className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                      {activeThread?.studentName}
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      Roll No. {activeThread?.rollNo} • {formatClassName(profile.classAssigned)}
                    </p>
                  </div>
                </div>

                <StatusBadge tone="emerald" dot>
                  Active Thread
                </StatusBadge>
              </div>

              <ChatWindow messages={messages} currentUid={profile.uid} onSend={send} />
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center p-10 bg-slate-50/40 dark:bg-slate-950/20">
              <EmptyState
                icon={MessageCircle}
                title="Select a conversation"
                description="Choose a student thread from the left list to inspect or reply to messages."
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
