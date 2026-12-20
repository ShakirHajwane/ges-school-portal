import React from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "../../contexts/ThemeContext";

/**
 * Compact header theme toggle that defaults to OS preference and lets users
 * switch between light and dark schemes seamlessly.
 */
export default function ThemeToggle({ className = "" }) {
  const { theme, preference, toggleTheme } = useTheme();
  const isDark = theme === "dark";
  const nextLabel = isDark ? "Switch to light mode" : "Switch to dark mode";
  const modeHint = preference === "system" ? "System" : isDark ? "Dark" : "Light";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={nextLabel}
      aria-pressed={isDark}
      title={`${nextLabel} (Current: ${modeHint})`}
      className={`h-10 w-10 min-h-[40px] rounded-lg bg-white dark:bg-slate-850 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-gold-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-navy-900 dark:hover:text-gold-200 transition-colors duration-150 flex items-center justify-center shadow-2xs ${className}`}
    >
      {isDark ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}
