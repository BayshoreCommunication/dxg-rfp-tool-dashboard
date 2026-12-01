/**
 * Fetch an export document and hand it to the browser as a download.
 *
 * The export buttons used to be plain links. When the backend refused (feature
 * off, nothing accepted, session expired) the browser navigated to the error
 * body and the planner was left on a raw JSON page. Fetching first keeps them
 * in the panel and turns the refusal into a sentence.
 *
 * The documents are small standalone HTML files, so buffering one into a Blob
 * costs nothing worth the worse failure mode of a native link.
 */

export const GENERIC_EXPORT_ERROR =
  "The download couldn't be prepared. Try again in a moment.";

const filenameFrom = (header: string | null, fallback: string) => {
  const match = header?.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i);
  if (!match) return fallback;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
};

export const exportErrorMessage = (status: number, bodyText: string): string => {
  let body: { code?: unknown; title?: unknown } = {};
  try {
    body = JSON.parse(bodyText);
  } catch {
    // Proxy refusals ("Unauthorized", "Upstream unavailable") are plain text
    // written for logs, not for planners.
  }
  const code = typeof body.code === "string" ? body.code : "";
  if (code.endsWith("_EXPORT_DISABLED")) return "Downloading isn't available yet.";
  if (status === 401) return "Your session has ended. Sign in again to download.";
  if (status === 502) return "The download service couldn't be reached. Try again in a moment.";
  // Backend titles are written for planners ("Generate an estimate before
  // exporting it."); anything else falls back to a plain sentence.
  if (typeof body.title === "string" && body.title.trim() && status < 500)
    return body.title.trim();
  return GENERIC_EXPORT_ERROR;
};

/** Resolves to undefined on success, or a message to show the planner. */
export async function downloadExport(
  url: string,
  fallbackFilename: string,
): Promise<string | undefined> {
  let response: Response;
  try {
    response = await fetch(url, { cache: "no-store", credentials: "same-origin" });
  } catch {
    return "The download service couldn't be reached. Check your connection and try again.";
  }
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    return exportErrorMessage(response.status, text);
  }
  const blob = await response.blob();
  const href = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement("a");
    anchor.href = href;
    anchor.download = filenameFrom(response.headers.get("content-disposition"), fallbackFilename);
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    // Revoke on the next tick: some browsers start the download asynchronously.
    setTimeout(() => URL.revokeObjectURL(href), 0);
  }
  return undefined;
}
