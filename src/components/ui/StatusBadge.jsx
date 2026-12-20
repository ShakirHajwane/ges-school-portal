import React from "react";

const TONE_CLASSES = {
  slate: "bg-slate-100 text-slate-700 ring-slate-600/15 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700",
  emerald: "bg-emerald-50 text-emerald-800 ring-emerald-700/20 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30",
  amber: "bg-amber-50 text-amber-800 ring-amber-600/25 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30",
  gold: "bg-gold-50 text-gold-800 ring-gold-600/25 dark:bg-gold-500/15 dark:text-gold-300 dark:ring-gold-400/30",
  rose: "bg-rose-50 text-crimson-800 ring-crimson-600/20 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30",
  indigo: "bg-navy-50 text-navy-800 ring-navy-600/20 dark:bg-navy-500/20 dark:text-navy-300 dark:ring-navy-400/30",
  navy: "bg-navy-50 text-navy-800 ring-navy-600/20 dark:bg-navy-500/20 dark:text-navy-300 dark:ring-navy-400/30",
  sky: "bg-sky-50 text-sky-800 ring-sky-700/20 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/30",
  violet: "bg-violet-50 text-violet-800 ring-violet-600/20 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/30",
};

const DOT_CLASSES = {
  slate: "bg-slate-500",
  emerald: "bg-emerald-600 dark:bg-emerald-400",
  amber: "bg-amber-600 dark:bg-amber-400",
  gold: "bg-gold-500 dark:bg-gold-400",
  rose: "bg-crimson-600 dark:bg-rose-400",
  indigo: "bg-navy-600 dark:bg-navy-300",
  navy: "bg-navy-600 dark:bg-navy-300",
  sky: "bg-sky-600 dark:bg-sky-400",
  violet: "bg-violet-600 dark:bg-violet-400",
};

/**
 * Crisp institutional status tag with subtle inset ring border across light and dark modes.
 */
export function StatusBadge({
  tone = "slate",
  dot = false,
  size = "sm",
  icon: Icon,
  className = "",
  children,
}) {
  const palette = TONE_CLASSES[tone] || TONE_CLASSES.slate;
  const dotColor = DOT_CLASSES[tone] || DOT_CLASSES.slate;
  const sizeClass =
    size === "md"
      ? "px-2.5 py-1 text-xs"
      : "px-2 py-0.5 text-[11px]";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md font-semibold tracking-tight ring-1 ring-inset whitespace-nowrap ${sizeClass} ${palette} ${className}`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor}`} aria-hidden="true" />}
      {Icon && <Icon size={12} className="shrink-0" aria-hidden="true" />}
      {children}
    </span>
  );
}

export default StatusBadge;
