"use client";

import Link from "next/link";
import type { ComponentProps, MouseEvent } from "react";
import { useSettingsSelect } from "./SettingsModalContext";

// A link to another settings page. On the full page it navigates; inside the settings dialog a
// plain click switches panel in place. Modified clicks (new tab, new window) stay links.
export default function SettingsPanelLink({ href, onClick, ...rest }: ComponentProps<typeof Link> & { href: string }) {
  const select = useSettingsSelect();
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (!select || event.defaultPrevented) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    select(href);
  };
  return <Link href={href} onClick={handleClick} {...rest} />;
}
