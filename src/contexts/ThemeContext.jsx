import React, { createContext, useContext, useEffect, useState, useCallback } from "react";

const STORAGE_KEY = "ges-theme";
const ThemeContext = createContext(null);

function getSystemTheme() {
  if (typeof window !== "undefined" && window.matchMedia) {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  return "light";
}

function getStoredPreference() {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    return val === "light" || val === "dark" ? val : "system";
  } catch {
    return "system";
  }
}

function applyDocumentTheme(preference, systemTheme) {
  if (typeof document === "undefined") return;
  const resolved = preference === "system" ? systemTheme : preference;
  const root = document.documentElement;
  root.classList.toggle("dark", resolved === "dark");
  root.classList.toggle("light", preference === "light");

  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute("content", preference === "system" ? "light dark" : preference);
  }
}

export function ThemeProvider({ children }) {
  const [systemTheme, setSystemTheme] = useState(getSystemTheme);
  const [preference, setPreferenceState] = useState(getStoredPreference);

  const theme = preference === "system" ? systemTheme : preference;

  useEffect(() => {
    applyDocumentTheme(preference, systemTheme);
  }, [preference, systemTheme]);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleSystemChange = (e) => {
      setSystemTheme(e.matches ? "dark" : "light");
    };
    mediaQuery.addEventListener("change", handleSystemChange);
    return () => mediaQuery.removeEventListener("change", handleSystemChange);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleStorage = (e) => {
      if (e.key === STORAGE_KEY) {
        setPreferenceState(e.newValue === "light" || e.newValue === "dark" ? e.newValue : "system");
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const setPreference = useCallback((nextPref) => {
    const normalized = nextPref === "light" || nextPref === "dark" ? nextPref : "system";
    try {
      if (normalized === "system") {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, normalized);
      }
    } catch {
      // Ignore storage access errors in restricted browsing modes
    }
    setPreferenceState(normalized);
  }, []);

  // Two-state quick toggle: flips rendered theme; returns to "system" when matching OS
  const toggleTheme = useCallback(() => {
    const target = theme === "light" ? "dark" : "light";
    setPreference(target === systemTheme ? "system" : target);
  }, [theme, systemTheme, setPreference]);

  return (
    <ThemeContext.Provider value={{ theme, preference, systemTheme, setPreference, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return ctx;
}

export default ThemeProvider;
