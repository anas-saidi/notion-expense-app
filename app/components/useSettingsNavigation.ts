"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type SettingsView = "settings" | "accounts" | "zakat";
const key = "financeSettingsView";
function current(state: unknown): SettingsView | null {
  const value = (state as Record<string, unknown> | null)?.[key];
  return value === "settings" || value === "accounts" || value === "zakat" ? value : null;
}

/** Same-URL history entries behave like screens even in the standalone app. */
export function useSettingsNavigation() {
  const [view, setView] = useState<SettingsView | null>(null);
  const returning = useRef(false);
  useEffect(() => {
    setView(current(window.history.state));
    const restore = (event: PopStateEvent) => {
      returning.current = false;
      setView(current(event.state));
    };
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);

  const open = useCallback((next: SettingsView) => {
    const before = window.history.state;
    if (returning.current || current(before) === next) return;
    window.history.pushState({ ...before, [key]: next }, "");
    setView(next);
  }, []);
  const back = useCallback((toApp = false) => {
    const active = current(window.history.state);
    if (!active || returning.current) return;
    returning.current = true;
    window.history.go(toApp && active !== "settings" ? -2 : -1);
  }, []);
  return { view, open, back };
}
