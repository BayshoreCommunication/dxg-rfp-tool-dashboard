"use client";

import { createContext, useContext } from "react";

// True while a settings page is rendered inside the settings modal. The modal has its own
// left-hand section list, so the page's own title and tab strip step aside.
const SettingsModalContext = createContext(false);

export const SettingsModalProvider = SettingsModalContext.Provider;

export function useInSettingsModal() {
  return useContext(SettingsModalContext);
}

// Inside the dialog, a link from one settings panel to another (Security → Audit log and back)
// switches panel in place, like the section list does, instead of navigating. Navigating would
// add a history entry, so closing the dialog would only step back to the previous panel.
const SettingsSelectContext = createContext<((href: string) => void) | null>(null);

export const SettingsSelectProvider = SettingsSelectContext.Provider;

export function useSettingsSelect() {
  return useContext(SettingsSelectContext);
}
