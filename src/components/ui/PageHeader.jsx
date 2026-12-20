import React from "react";

/**
 * Institutional academic page header with optional eyebrow, Source Serif 4 title,
 * semantic badge, subtitle, hairline divider, and right-aligned action slot.
 */
export function PageHeader({
  eyebrow,
  title,
  subtitle,
  description,
  badge,
  actions,
  className = "",
}) {
  const sub = subtitle ?? description;
  return (
    <div
      className={`flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 dark:border-slate-800 pb-4 ${className}`}
    >
      <div className="min-w-0">
        {eyebrow && (
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-gold-700 dark:text-gold-400 mb-1">
            {eyebrow}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-2xl sm:text-[1.65rem] font-semibold tracking-tight text-navy-900 dark:text-slate-100 font-display leading-tight">
            {title}
          </h2>
          {badge}
        </div>
        {sub && (
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-2xl leading-relaxed">
            {sub}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
}

export default PageHeader;
