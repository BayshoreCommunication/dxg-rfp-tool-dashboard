"use client";

import { useSyncExternalStore } from "react";

import { THEME_STORAGE_KEY, type Theme } from "./themeScript";

export { THEME_INIT_SCRIPT, THEME_STORAGE_KEY, type Theme } from "./themeScript";

// Paints the theme on <html>. Where the browser supports View Transitions, the old and new
// pages cross-fade (timing in globals.css) instead of snapping; elsewhere, or with reduced
// motion asked for, it switches at once.
export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  const paint = () => {
    root.classList.toggle("dark", theme === "dark");
    root.dataset.theme = theme;
  };
  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (typeof document.startViewTransition !== "function" || reduceMotion) {
    paint();
    return;
  }
  document.startViewTransition(paint);
}

export function setTheme(theme: Theme) {
  applyTheme(theme);
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Storage blocked (private window, site data off): the switch still works for this visit.
  }
}

const subscribe = (onChange: () => void) => {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
};

// Follows the `dark` class on <html>, whoever sets it.
export function useIsDarkTheme() {
  return useSyncExternalStore(
    subscribe,
    () => document.documentElement.classList.contains("dark"),
    () => false,
  );
}
