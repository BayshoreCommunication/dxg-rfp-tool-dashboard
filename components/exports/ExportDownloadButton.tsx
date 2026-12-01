"use client";
import { useState } from "react";
import { downloadExport } from "@/lib/exportDownload";

/**
 * A download control for an export document. Panels render it only when the
 * read they already make says the export is served (`exportEnabled`), and any
 * refusal that still happens is reported through `onError` into the panel's
 * own alert instead of navigating away to an error body.
 */
export default function ExportDownloadButton({
  href,
  filename,
  className,
  onError,
  children,
}: {
  href: string;
  filename: string;
  className: string;
  onError: (message: string | undefined) => void;
  children: React.ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const download = async () => {
    setBusy(true);
    onError(undefined);
    const failure = await downloadExport(href, filename);
    setBusy(false);
    if (failure) onError(failure);
  };
  return (
    <button
      type="button"
      disabled={busy}
      aria-busy={busy}
      onClick={() => void download()}
      className={`${className} disabled:cursor-wait disabled:opacity-60`}
    >
      {busy ? "Preparing…" : children}
    </button>
  );
}
