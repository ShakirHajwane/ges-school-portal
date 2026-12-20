import React from "react";

export function SkeletonBlock({ className = "h-4 w-full" }) {
  return <div className={`skeleton rounded-md ${className}`} aria-hidden="true" />;
}

export function SkeletonCard({ lines = 2, hasIcon = true, className = "" }) {
  return (
    <div
      className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 border-t-2 border-t-slate-200 dark:border-t-slate-700 rounded-lg p-5 shadow-xs ${className}`}
      aria-hidden="true"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 space-y-2.5">
          <div className="skeleton h-3 w-24 rounded" />
          <div className="skeleton h-7 w-20 rounded-md" />
        </div>
        {hasIcon && <div className="skeleton w-9 h-9 rounded-md shrink-0" />}
      </div>
      {lines > 0 && (
        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 space-y-2">
          {Array.from({ length: lines }).map((_, idx) => (
            <div
              key={idx}
              className={`skeleton h-3 rounded ${idx === lines - 1 ? "w-2/3" : "w-full"}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function SkeletonTable({ rows = 5, cols = 4, className = "" }) {
  return (
    <div
      className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden shadow-xs ${className}`}
      aria-hidden="true"
    >
      <div
        className="bg-navy-800/10 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 px-4 py-3 grid gap-4"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: cols }).map((_, idx) => (
          <div key={idx} className="skeleton h-3 w-20 rounded" />
        ))}
      </div>
      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {Array.from({ length: rows }).map((_, rIdx) => (
          <div
            key={rIdx}
            className="px-4 py-3.5 grid gap-4 items-center"
            style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: cols }).map((_, cIdx) => (
              <div
                key={cIdx}
                className={`skeleton h-3.5 rounded ${cIdx === 0 ? "w-3/4" : "w-1/2"}`}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
