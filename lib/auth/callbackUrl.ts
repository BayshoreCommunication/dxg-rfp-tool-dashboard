/* Where a sign-in goes when it finishes. The proxy and the session-expired redirects put the page
   the member was on in ?callbackUrl=; only a path on this app is followed, anything else goes to
   the dashboard. A leading "//" or any backslash would let the browser read the value as another
   host ("/\evil.com" becomes "//evil.com"), so both are refused, as are control characters. The
   auth pages themselves are refused too, so a sign-in never lands back on a sign-in. */

export const DEFAULT_SIGNED_IN_PATH = "/dashboard";

const AUTH_PAGES = ["/sign-in", "/sign-up"];

export const safeCallbackPath = (value: unknown): string => {
  if (typeof value !== "string") return DEFAULT_SIGNED_IN_PATH;
  if (!value.startsWith("/") || value.startsWith("//")) return DEFAULT_SIGNED_IN_PATH;
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return DEFAULT_SIGNED_IN_PATH;
  const path = value.split(/[?#]/, 1)[0];
  if (AUTH_PAGES.some((page) => path === page || path.startsWith(`${page}/`))) {
    return DEFAULT_SIGNED_IN_PATH;
  }
  return value;
};

export const SESSION_EXPIRED_REASON = "session-expired";
export const SESSION_EXPIRED_MESSAGE = "Your session expired. Sign in again to continue.";
