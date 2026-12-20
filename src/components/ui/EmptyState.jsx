import React from "react";
import { Inbox } from "lucide-react";

/**
 * Dignified empty-state ledger panel with framed icon seal, message, and optional CTA.
 */
export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  compact = false,
  className = "",
}) {
  return (
    <div
      className={`text-center bg-slate-50/60 dark:bg-slate-900/60 rounded-lg border border-dashed border-slate-300/80 dark:border-slate-700/80 flex flex-col items-center justify-center ${
        compact ? "py-7 px-4" : "py-11 px-6"
      } ${className}`}
    >
      <div className="w-11 h-11 rounded-md bg-white dark:bg-slate-850 text-navy-600/70 dark:text-navy-300 border border-slate-200 dark:border-slate-700 shadow-2xs flex items-center justify-center mb-3">
        <Icon size={20} />
      </div>
      <h4 className="text-sm font-semibold text-navy-900 dark:text-slate-100">{title}</h4>
      {description && (
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-sm leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export default EmptyState;
