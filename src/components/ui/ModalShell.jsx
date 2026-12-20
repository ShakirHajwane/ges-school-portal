import React, { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

const WIDTH_CLASS = {
  sm: "max-w-sm",
  md: "max-w-lg",
  lg: "max-w-2xl",
  xl: "max-w-4xl",
};

/**
 * Accessible native <dialog> shell with institutional navy/gold top rule,
 * Source Serif 4 heading, Escape dismissal, and optional nonDismissible mode.
 */
export function ModalShell({
  open,
  onClose,
  title,
  description,
  icon,
  maxWidth = "md",
  nonDismissible = false,
  footer,
  children,
  className = "",
  ariaLabel,
}) {
  const dialogRef = useRef(null);
  const pressedBackdropRef = useRef(false);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleCancel = (e) => {
    e.preventDefault();
    if (!nonDismissible) {
      onClose?.();
    }
  };

  const handlePointerDown = (e) => {
    pressedBackdropRef.current = e.target === dialogRef.current;
  };

  const handlePointerUp = (e) => {
    if (!nonDismissible && pressedBackdropRef.current && e.target === dialogRef.current) {
      onClose?.();
    }
    pressedBackdropRef.current = false;
  };

  return (
    <dialog
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? titleId : undefined}
      aria-label={!title ? ariaLabel || "Dialog" : undefined}
      aria-describedby={description ? descId : undefined}
      onCancel={handleCancel}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      className={`open:flex items-center justify-center w-[calc(100%-2rem)] ${WIDTH_CLASS[maxWidth] || WIDTH_CLASS.md} m-auto p-0 bg-transparent border-0 overflow-visible backdrop:bg-[#060f1a]/65 backdrop:backdrop-blur-sm no-print`}
    >
      {open ? (
        <div
          className={`w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 border-t-[3px] border-t-navy-700 dark:border-t-gold-400 rounded-lg shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 ${className}`}
        >
          {(title || !nonDismissible) && (
            <div className="flex items-start justify-between gap-4 px-5 py-4 bg-slate-50/70 dark:bg-slate-950/40 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-start gap-3 min-w-0">
                {icon && <div className="shrink-0 mt-0.5">{icon}</div>}
                <div className="min-w-0">
                  {title && (
                    <h1
                      id={titleId}
                      className="text-lg font-semibold text-navy-900 dark:text-slate-100 font-display leading-snug"
                    >
                      {title}
                    </h1>
                  )}
                  {description && (
                    <p id={descId} className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {description}
                    </p>
                  )}
                </div>
              </div>
              {!nonDismissible && onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close dialog"
                  className="w-8 h-8 -mr-1 -mt-0.5 rounded-md text-slate-400 hover:text-navy-800 hover:bg-slate-200/70 dark:hover:text-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors shrink-0"
                >
                  <X size={18} />
                </button>
              )}
            </div>
          )}

          <div className="px-5 py-5 max-h-[75vh] overflow-y-auto scroll-thin">{children}</div>

          {footer && (
            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50">
              {footer}
            </div>
          )}
        </div>
      ) : null}
    </dialog>
  );
}

export default ModalShell;
