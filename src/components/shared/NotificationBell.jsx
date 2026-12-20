// C:\SchoolKEM\src\components\shared\NotificationBell.jsx
import React, { useEffect, useRef, useState } from "react";
import {
  Bell, CheckCircle2, XCircle, AlertOctagon, IndianRupee, MessageCircle,
  Megaphone, ShieldAlert, Trash2, X, Calendar, BellRing
} from "lucide-react";
import { useNotifications } from "../../contexts/NotificationContext";
import { useAuth } from "../../contexts/AuthContext";
import { formatRelativeTime } from "../../lib/format";
import { BellButton, ConfirmDialog, EmptyState, StatusBadge } from "./UIBits";
import { FEES_ENABLED } from "../../lib/features";

const ICONS = {
  attendance_present: CheckCircle2,
  attendance_absent: XCircle,
  complaint: AlertOctagon,
  defaulter: ShieldAlert,
  fee: IndianRupee,
  chat: MessageCircle,
  announcement: Megaphone,
  urgent: AlertOctagon,
  proxy_assigned: Calendar,
};

const ICON_TONES = {
  attendance_present: "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-400",
  attendance_absent: "text-rose-600 bg-rose-50 dark:bg-rose-950/60 dark:text-rose-400",
  complaint: "text-rose-600 bg-rose-50 dark:bg-rose-950/60 dark:text-rose-400",
  defaulter: "text-amber-600 bg-amber-50 dark:bg-amber-950/60 dark:text-amber-400",
  fee: "text-indigo-600 bg-indigo-50 dark:bg-indigo-950/60 dark:text-indigo-400",
  chat: "text-sky-600 bg-sky-50 dark:bg-sky-950/60 dark:text-sky-400",
  announcement: "text-violet-600 bg-violet-50 dark:bg-violet-950/60 dark:text-violet-400",
  urgent: "text-rose-600 bg-rose-50 dark:bg-rose-950/60 dark:text-rose-400",
  proxy_assigned: "text-amber-700 bg-amber-50 dark:bg-amber-950/70 dark:text-amber-300 ring-1 ring-inset ring-amber-600/20 dark:ring-amber-500/30",
};

function NotificationRow({ n, onClear }) {
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startX = useRef(0);
  const Icon = ICONS[n.type] || Bell;
  const tone = ICON_TONES[n.type] || "text-slate-600 bg-slate-100 dark:bg-slate-800 dark:text-slate-300";
  const isProxy = n.type === "proxy_assigned";

  const onPointerDown = (e) => {
    startX.current = e.clientX;
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e) => {
    if (!dragging) return;
    setDragX(e.clientX - startX.current);
  };

  const onPointerUp = () => {
    setDragging(false);
    if (Math.abs(dragX) > 90) {
      onClear(n.id);
    } else {
      setDragX(0);
    }
  };

  return (
    <div className="relative overflow-hidden rounded-lg">
      <div className="absolute inset-0 bg-rose-600 flex items-center justify-end px-4">
        <Trash2 size={15} className="text-white" />
      </div>
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        style={{ transform: `translateX(${dragX}px)`, transition: dragging ? "none" : "transform 200ms ease" }}
        className={`relative p-3 rounded-lg flex gap-3 touch-pan-y select-none border transition-colors ${
          isProxy
            ? "bg-amber-50/90 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/70"
            : "bg-slate-50/80 dark:bg-slate-800/60 border-slate-200/70 dark:border-slate-800"
        } ${!n.read ? "ring-1 ring-indigo-500/25 dark:ring-indigo-400/25" : ""}`}
      >
        <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${tone}`}>
          <Icon size={15} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            {isProxy && <StatusBadge tone="amber">Proxy</StatusBadge>}
            <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">{n.title}</h4>
            {!n.read && <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0" />}
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed break-words mt-0.5">
            {n.message}
          </p>
          <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500 mt-1">
            {formatRelativeTime(n.timestamp)}
          </p>
        </div>
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onClear(n.id);
          }}
          className="shrink-0 self-start text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors p-1 rounded"
          aria-label="Clear notification"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  );
}

export default function NotificationBell() {
  const { profile } = useAuth();
  const {
    notifications,
    unreadCount,
    markAllRead,
    clearOne,
    clearAll,
    pushPermission,
    requestPushPermission,
    pushToast,
  } = useNotifications();
  const [open, setOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [ring, setRing] = useState(false);
  const wrapRef = useRef(null);
  const prevCount = useRef(unreadCount);

  useEffect(() => {
    if (unreadCount > prevCount.current) {
      setRing(true);
      const t = setTimeout(() => setRing(false), 700);
      return () => clearTimeout(t);
    }
    prevCount.current = unreadCount;
  }, [unreadCount]);

  useEffect(() => {
    function onClickOutside(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    }
    function onKeyDown(e) {
      if (e.key === "Escape" && open) setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onClickOutside);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const toggleOpen = () => {
    const next = !open;
    setOpen(next);
    if (next && unreadCount > 0) markAllRead();
  };

  const handleEnablePush = async () => {
    const res = await requestPushPermission();
    if (res === "granted") {
      pushToast("Push Alerts Enabled", "You will now receive instant system push notifications for proxy duties and alerts.", "success");
    } else if (res === "denied") {
      pushToast("Permission Blocked", "Please allow notifications in your browser address bar settings.", "error");
    }
  };

  return (
    <div className="relative" ref={wrapRef}>
      <BellButton count={unreadCount} onClick={toggleOpen} ring={ring} />

      {open && (
        <div className="absolute -right-2 sm:right-0 top-full mt-2.5 w-80 sm:w-96 bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 p-3.5 z-50 animate-in slide-in-from-top-4 fade-in">
          <div className="flex justify-between items-center mb-3 px-1">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Notifications</h3>
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 px-2 py-1 rounded-md transition-colors"
              >
                Clear all
              </button>
            )}
          </div>

          {/* Native Push Permission Banner if not yet granted */}
          {pushPermission === "default" && (
            <div className="mb-3 p-2.5 rounded-lg bg-indigo-50/80 dark:bg-indigo-950/50 border border-indigo-200/70 dark:border-indigo-900/60 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <BellRing size={14} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span className="text-xs font-medium text-indigo-900 dark:text-indigo-200 truncate">
                  Enable device push alerts
                </span>
              </div>
              <button
                type="button"
                onClick={handleEnablePush}
                className="h-7 px-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-md text-xs font-medium shrink-0 transition-colors"
              >
                Enable
              </button>
            </div>
          )}

          <div className="max-h-96 overflow-y-auto scroll-thin space-y-2 pr-0.5">
            {notifications.length === 0 ? (
              <EmptyState
                compact
                icon={Bell}
                title="You're all caught up"
                description={
                  profile?.role === "staff"
                    ? "New alerts about proxy duties, attendance, announcements, and messages will show up here."
                    : FEES_ENABLED
                    ? "New alerts about attendance, fees, announcements, and messages will show up here."
                    : "New alerts about attendance, announcements, and messages will show up here."
                }
              />
            ) : (
              notifications.map((n) => <NotificationRow key={n.id} n={n} onClear={clearOne} />)
            )}
          </div>
          {notifications.length > 0 && (
            <p className="text-[11px] text-center text-slate-400 dark:text-slate-500 mt-2.5">
              Swipe or tap × to dismiss
            </p>
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirmClear}
        title="Clear all notifications?"
        description="This removes your entire notification history. This can't be undone."
        confirmLabel="Clear all"
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => {
          clearAll();
          setConfirmClear(false);
        }}
      />
    </div>
  );
}
