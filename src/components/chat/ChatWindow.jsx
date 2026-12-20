import React, { useEffect, useRef, useState } from "react";
import { Send, MessageCircle } from "lucide-react";
import { formatRelativeTime } from "../../lib/format";
import { EmptyState } from "../ui";

export default function ChatWindow({
  messages,
  currentUid,
  onSend,
  disabled,
  placeholder = "Type a secure message...",
}) {
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const scrollContainerRef = useRef(null);

  // Scroll only the inner messages list, never the outer document
  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
    }
  }, [messages.length]);

  const submit = async (e) => {
    e.preventDefault();
    if (!input.trim() || sending || disabled) return;
    setSending(true);
    const text = input.trim();
    setInput("");
    try {
      await onSend(text);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto scroll-thin p-4 sm:p-5 space-y-3.5 bg-slate-50/50 dark:bg-slate-950/30"
      >
        {messages.length === 0 ? (
          <div className="h-full flex items-center justify-center">
            <EmptyState
              compact
              icon={MessageCircle}
              title="No messages yet"
              description="Send a message below to start the conversation."
            />
          </div>
        ) : (
          messages.map((msg) => {
            const isMe = msg.senderUid === currentUid;
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  isMe ? "items-end" : "items-start"
                } animate-in fade-in slide-in-from-bottom-1`}
              >
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1 px-1">
                  {msg.senderName}
                </span>
                <div
                  className={`px-4 py-2.5 max-w-[85%] sm:max-w-[72%] rounded-xl text-sm break-words leading-relaxed ${
                    isMe
                      ? "bg-indigo-600 text-white rounded-br-xs"
                      : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 rounded-bl-xs shadow-2xs"
                  }`}
                >
                  {msg.text}
                </div>
                <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500 mt-1 px-1 tabular-nums">
                  {formatRelativeTime(msg.timestamp)}
                </span>
              </div>
            );
          })
        )}
      </div>

      <form
        onSubmit={submit}
        className="p-3.5 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2.5 shrink-0"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (
              (e.nativeEvent?.isComposing || e.isComposing || e.keyCode === 229) &&
              e.key === "Enter"
            ) {
              e.preventDefault();
            }
          }}
          placeholder={placeholder}
          disabled={disabled}
          aria-label="Message input"
          className="control-input flex-1"
        />
        <button
          type="submit"
          disabled={!input.trim() || sending || disabled}
          className="btn-primary h-10 px-4 shrink-0"
          aria-label="Send message"
        >
          <Send size={15} />
          <span className="hidden sm:inline">Send</span>
        </button>
      </form>
    </div>
  );
}
