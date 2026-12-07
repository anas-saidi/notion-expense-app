"use client";

import { useSyncExternalStore } from "react";

const reducedEffects = [
  "(prefers-reduced-transparency: reduce)",
  "(prefers-contrast: more)",
  "(forced-colors: active)",
  "(prefers-reduced-motion: reduce)",
];

function read() {
  if (typeof window === "undefined" || typeof ResizeObserver === "undefined" ||
      typeof window.matchMedia !== "function" || !window.CSS ||
      reducedEffects.some(query => window.matchMedia(query).matches) ||
      !(CSS.supports("backdrop-filter", "blur(3px)") || CSS.supports("-webkit-backdrop-filter", "blur(3px)"))) return "solid";
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function subscribe(notify: () => void) {
  const queries = reducedEffects.map(query => window.matchMedia(query));
  queries.forEach(query => query.addEventListener("change", notify));
  const theme = new MutationObserver(notify);
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => {
    queries.forEach(query => query.removeEventListener("change", notify));
    theme.disconnect();
  };
}

const onServer = () => "solid";
export function useMobileGlass() {
  return useSyncExternalStore(subscribe, read, onServer);
}
