import React from "react";

const TONE_MAP = {
  indigo: {
    rail: "border-t-navy-600 dark:border-t-navy-400",
    icon: "bg-navy-50 text-navy-700 ring-navy-600/15 dark:bg-navy-500/20 dark:text-navy-300 dark:ring-navy-400/25",
    value: "text-navy-900 dark:text-slate-100",
  },
  navy: {
    rail: "border-t-navy-700 dark:border-t-navy-400",
    icon: "bg-navy-50 text-navy-700 ring-navy-600/15 dark:bg-navy-500/20 dark:text-navy-300 dark:ring-navy-400/25",
    value: "text-navy-900 dark:text-slate-100",
  },
  gold: {
    rail: "border-t-gold-500 dark:border-t-gold-400",
    icon: "bg-gold-50 text-gold-700 ring-gold-600/20 dark:bg-gold-500/15 dark:text-gold-300 dark:ring-gold-400/25",
    value: "text-gold-800 dark:text-gold-300",
  },
  emerald: {
    rail: "border-t-emerald-600 dark:border-t-emerald-400",
    icon: "bg-emerald-50 text-emerald-700 ring-emerald-600/15 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-400/25",
    value: "text-emerald-800 dark:text-emerald-300",
  },
  amber: {
    rail: "border-t-amber-500 dark:border-t-amber-400",
    icon: "bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-400/25",
    value: "text-amber-800 dark:text-amber-300",
  },
  rose: {
    rail: "border-t-crimson-600 dark:border-t-rose-400",
    icon: "bg-rose-50 text-crimson-700 ring-rose-600/20 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-400/25",
    value: "text-crimson-700 dark:text-rose-300",
  },
  sky: {
    rail: "border-t-sky-600 dark:border-t-sky-400",
    icon: "bg-sky-50 text-sky-700 ring-sky-600/15 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-400/25",
    value: "text-sky-800 dark:text-sky-300",
  },
  violet: {
    rail: "border-t-violet-600 dark:border-t-violet-400",
    icon: "bg-violet-50 text-violet-700 ring-violet-600/15 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-400/25",
    value: "text-violet-800 dark:text-violet-300",
  },
  slate: {
    rail: "border-t-slate-400 dark:border-t-slate-600",
    icon: "bg-slate-100 text-slate-600 ring-slate-500/15 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700",
    value: "text-slate-900 dark:text-slate-100",
  },
};

/**
 * Executive SIS scorecard KPI card featuring a subtle top semantic accent rule,
 * clear non-truncating label, tabular numeric readout, and icon seal.
 */
export function StatCard({
  label,
  value,
  icon: Icon,
  tone = "indigo",
  meta,
  trend,
  loading = false,
  onClick,
  className = "",
}) {
  const palette = TONE_MAP[tone] || TONE_MAP.indigo;
  const metaNode = meta ?? trend;
  const InteractiveTag = onClick ? "button" : "div";

  return (
    <InteractiveTag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={`w-full text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-t-[2.5px] ${palette.rail} rounded-lg p-4 sm:p-5 shadow-xs transition-colors duration-150 ${
        onClick
          ? "hover:border-navy-300 dark:hover:border-navy-600 hover:bg-slate-50/50 dark:hover:bg-slate-850/60 focus-visible:ring-2 focus-visible:ring-navy-500"
          : ""
      } ${className}`}
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400 leading-snug">
            {label}
          </p>
          {loading || value === null || value === undefined ? (
            <div className="mt-2.5 h-8 w-20 rounded-md skeleton" />
          ) : (
            <p className={`mt-1.5 text-2xl sm:text-[1.7rem] font-semibold tracking-tight tabular-nums leading-none ${palette.value}`}>
              {value}
            </p>
          )}
        </div>
        {Icon && (
          <div className={`w-9 h-9 rounded-md ring-1 ring-inset flex items-center justify-center shrink-0 ${palette.icon}`}>
            <Icon size={17} />
          </div>
        )}
      </div>
      {metaNode && (
        <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          {typeof metaNode === "string" ? <span className="truncate font-medium">{metaNode}</span> : metaNode}
        </div>
      )}
    </InteractiveTag>
  );
}

export default StatCard;
