"use client";

import { useMemo } from "react";
import { useSettingsAccess } from "./SettingsAccessContext";

export type SettingsSection = {
  href: string;
  label: string;
  // Other paths that belong to this tab (the audit log under Security).
  alsoMatches?: readonly string[];
};

// The Settings tabs, one per page, in order. Members and teams have their own Team page (/team). Vendors and Templates are added only for roles that
// can use them, so the list is complete on first render and nothing pops in later.
const GENERAL: SettingsSection = { href: "/settings", label: "General" };
const SECURITY: SettingsSection = { href: "/settings/security", label: "Security", alsoMatches: ["/settings/audit"] };
// ORG-607: every role that can read the vendor list (not a Viewer).
const VENDORS: SettingsSection = { href: "/settings/vendors", label: "Vendors" };
// ORG-605: every role that can use proposal templates (not a Viewer).
const TEMPLATES: SettingsSection = { href: "/settings/templates", label: "Templates" };
const BILLING: SettingsSection = { href: "/settings/billing", label: "Plan & billing" };
// Subscriptions phase 4b (D4): the Owner and Admins only.
const USAGE: SettingsSection = { href: "/settings/usage", label: "Usage" };

export const isSectionActive = (section: SettingsSection, pathname: string): boolean =>
  [section.href, ...(section.alsoMatches ?? [])].some(
    (path) => pathname === path || (path !== "/settings" && pathname.startsWith(`${path}/`)),
  );

export function useSettingsSections(): SettingsSection[] {
  const access = useSettingsAccess();
  const showVendors = access?.vendors.canRead ?? false;
  const showTemplates = access?.templates.canUse ?? false;
  const showUsage = access?.usage.canRead ?? false;
  return useMemo(
    () => [
      GENERAL,
      SECURITY,
      ...(showVendors ? [VENDORS] : []),
      ...(showTemplates ? [TEMPLATES] : []),
      BILLING,
      ...(showUsage ? [USAGE] : []),
    ],
    [showVendors, showTemplates, showUsage],
  );
}
