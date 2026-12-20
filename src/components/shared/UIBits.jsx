import React, { useEffect, useRef } from "react";
import { CheckCircle2, XCircle, Bell, Info, X, AlertTriangle } from "lucide-react";
import {
  PageHeader,
  StatCard,
  StatusBadge,
  EmptyState,
  SkeletonBlock,
  SkeletonCard,
  SkeletonTable,
  ModalShell,
} from "../ui";

export {
  PageHeader,
  StatCard,
  StatusBadge,
  EmptyState,
  SkeletonBlock,
  SkeletonCard,
  SkeletonTable,
  ModalShell,
};

// ---------------------------------------------------------------------------
// Toast stack
// ---------------------------------------------------------------------------
export function ToastStack({ toasts, onDismiss }) {
  return (
    <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[9999] flex flex-col gap-2.5 pointer-events-none w-full max-w-sm px-4 no-print">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className={`pointer-events-auto p-3.5 rounded-xl shadow-lg border flex gap-3 items-start backdrop-blur-xl animate-in slide-in-from-top-8 fade-in ${
            toast.type === "success"
              ? "bg-emerald-600/95 border-emerald-500 text-white"
              : toast.type === "error"
              ? "bg-rose-600/95 border-rose-500 text-white"
              : "bg-white/95 dark:bg-slate-900/95 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
          }`}
        >
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
              toast.type === "success" || toast.type === "error"
                ? "bg-white/20 text-white"
                : "bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400"
            }`}
          >
            {toast.type === "success" && <CheckCircle2 size={17} />}
            {toast.type === "error" && <XCircle size={17} />}
            {(!toast.type || toast.type === "info") && <Info size={17} />}
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="text-sm font-semibold leading-tight">{toast.title}</h4>
            {toast.message && (
              <p className="text-xs opacity-90 leading-snug mt-0.5 break-words">{toast.message}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            className="shrink-0 p-1 rounded-md opacity-70 hover:opacity-100 transition-opacity"
            aria-label="Dismiss notification"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// CircularStat
// ---------------------------------------------------------------------------
export function CircularStat({ percent, size = 128, stroke = 12, label, sublabel, tone, dark = false }) {
  const clamped = Math.max(0, Math.min(100, percent));
  const resolvedTone = tone || (clamped < 75 ? "rose" : "emerald");
  const toneRing = {
    rose: "text-rose-500",
    emerald: "text-emerald-500",
    indigo: "text-indigo-500",
    amber: "text-amber-500",
  }[resolvedTone];
  // `dark` here is a per-instance prop (used when this stat sits on a card
  // that's already dark, like a gradient hero card) — separate from the
  // app-wide light/dark theme. We additionally thread in `dark:` variants
  // for the app theme so this also looks right in the normal case.
  const toneTrack = dark
    ? { rose: "border-rose-900", emerald: "border-emerald-900", indigo: "border-indigo-900", amber: "border-amber-900" }[resolvedTone]
    : {
        rose: "border-rose-50 dark:border-rose-900/60",
        emerald: "border-emerald-50 dark:border-emerald-900/60",
        indigo: "border-indigo-50 dark:border-indigo-900/60",
        amber: "border-amber-50 dark:border-amber-900/60",
      }[resolvedTone];

  return (
    <div className="flex flex-col items-center text-center">
      <div
        className={`rounded-full flex items-center justify-center relative ${toneTrack}`}
        style={{ width: size, height: size, borderWidth: stroke }}
      >
        <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 36 36">
          <path
            className={`${toneRing} ring-draw`}
            strokeDasharray={`${clamped}, 100`}
            strokeWidth="4"
            strokeLinecap="round"
            stroke="currentColor"
            fill="none"
            d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
          />
        </svg>
        <span
          className={`font-semibold tabular-nums tracking-tight ${dark ? "text-white" : "text-slate-900 dark:text-slate-100"}`}
          style={{ fontSize: size * 0.22 }}
        >
          {clamped}%
        </span>
      </div>
      {label && (
        <h3 className={`text-sm font-semibold mt-3 ${dark ? "text-slate-200" : "text-slate-800 dark:text-slate-100"}`}>
          {label}
        </h3>
      )}
      {sublabel && (
        <p className={`text-xs mt-0.5 tabular-nums ${dark ? "text-slate-400" : "text-slate-500 dark:text-slate-400"}`}>
          {sublabel}
        </p>
      )}
    </div>
  );
}

export function CircularStatSkeleton({ size = 128 }) {
  return <div className="rounded-full skeleton" style={{ width: size, height: size }} aria-hidden="true" />;
}

// ---------------------------------------------------------------------------
// Error state
// ---------------------------------------------------------------------------
export function ErrorState({ title = "Something went wrong", description, onRetry }) {
  return (
    <div className="text-center py-12 px-6 bg-rose-50/80 dark:bg-rose-950/30 rounded-xl border border-rose-200/80 dark:border-rose-900/60 flex flex-col items-center">
      <div className="w-11 h-11 rounded-lg bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 ring-1 ring-inset ring-rose-200 dark:ring-rose-800 flex items-center justify-center mb-3">
        <AlertTriangle size={20} />
      </div>
      <h4 className="text-sm font-semibold text-rose-800 dark:text-rose-300">{title}</h4>
      {description && (
        <p className="text-xs sm:text-sm text-rose-600/90 dark:text-rose-400/90 mt-1 max-w-sm">
          {description}
        </p>
      )}
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 h-9 px-4 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-medium text-xs sm:text-sm transition-colors"
        >
          Try again
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Badge (backward-compatible wrapper around StatusBadge)
// ---------------------------------------------------------------------------
export function Badge({ tone = "slate", children, className = "" }) {
  return (
    <StatusBadge tone={tone} className={className}>
      {children}
    </StatusBadge>
  );
}

// ---------------------------------------------------------------------------
// Confirm dialog (powered by accessible native <dialog> ModalShell)
// ---------------------------------------------------------------------------
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  tone = "rose",
  onConfirm,
  onCancel,
}) {
  const toneBtn =
    tone === "rose"
      ? "bg-rose-600 hover:bg-rose-700 text-white"
      : "bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white";
  const iconTone =
    tone === "rose"
      ? "bg-rose-50 text-rose-600 ring-rose-600/20 dark:bg-rose-500/15 dark:text-rose-400 dark:ring-rose-500/30"
      : "bg-indigo-50 text-indigo-600 ring-indigo-600/20 dark:bg-indigo-500/15 dark:text-indigo-400 dark:ring-indigo-500/30";

  return (
    <ModalShell
      open={open}
      onClose={onCancel}
      maxWidth="sm"
      title={title}
      icon={
        <div className={`w-9 h-9 rounded-lg ring-1 ring-inset flex items-center justify-center ${iconTone}`}>
          <AlertTriangle size={18} />
        </div>
      }
      footer={
        <>
          <button
            type="button"
            autoFocus
            onClick={onCancel}
            className="btn-secondary h-9 px-3.5 text-xs sm:text-sm"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`inline-flex items-center justify-center h-9 px-3.5 rounded-lg font-medium text-xs sm:text-sm transition-colors ${toneBtn}`}
          >
            {confirmLabel}
          </button>
        </>
      }
    >
      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
        {description || "Please confirm that you want to proceed with this action."}
      </p>
    </ModalShell>
  );
}

// ---------------------------------------------------------------------------
// Bell icon shell with unread dot
// ---------------------------------------------------------------------------
export function BellButton({ count, onClick, ring }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Notifications${count ? `, ${count} unread` : ""}`}
      className="relative h-10 w-10 min-h-[40px] rounded-lg bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-navy-900 dark:hover:text-white transition-colors duration-150 flex items-center justify-center shadow-2xs"
    >
      <Bell size={18} className={ring ? "animate-bell-ring" : ""} />
      {count > 0 && (
        <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-rose-600 rounded-full ring-2 ring-white dark:ring-slate-950 text-[10px] font-semibold tabular-nums text-white flex items-center justify-center">
          {count > 9 ? "9+" : count}
        </span>
      )}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Image Lightbox (Zoomed PFP)
// ---------------------------------------------------------------------------
export function ImageLightbox({ src, isOpen, onClose }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && src && !dialog.open) {
      dialog.showModal();
    } else if ((!isOpen || !src) && dialog.open) {
      dialog.close();
    }
  }, [isOpen, src]);

  return (
    <dialog
      ref={dialogRef}
      aria-label="Enlarged profile photo"
      onCancel={(e) => {
        e.preventDefault();
        onClose?.();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose?.();
      }}
      className="open:flex items-center justify-center max-w-[92vw] max-h-[90vh] m-auto p-0 bg-transparent border-0 overflow-visible backdrop:bg-slate-950/90 backdrop:backdrop-blur-md no-print"
    >
      {isOpen && src ? (
        <div className="relative animate-in fade-in zoom-in-95">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close enlarged photo"
            className="absolute -top-3 -right-3 w-9 h-9 rounded-full bg-slate-900/90 text-white border border-white/15 hover:bg-slate-800 flex items-center justify-center shadow-lg transition-colors"
          >
            <X size={16} />
          </button>
          <img
            src={src}
            className="max-w-[88vw] max-h-[82vh] object-contain rounded-xl shadow-2xl border border-white/10"
            alt="Enlarged profile"
          />
        </div>
      ) : null}
    </dialog>
  );
}
