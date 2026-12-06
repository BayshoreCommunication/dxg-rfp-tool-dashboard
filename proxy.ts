import type {
  NextFetchEvent,
  NextProxy,
  NextRequest,
} from "next/server";
import type { NextAuthRequest } from "next-auth";
import { NextResponse } from "next/server";
import { auth } from "./auth";
import {
  ORGANIZATION_BLOCKED_CODE,
  ORGANIZATION_BLOCKED_MESSAGE,
  ORGANIZATION_BLOCKED_SIGN_OUT_PATH,
} from "./lib/auth/organizationBlocked";
import { isDocumentNavigation } from "./lib/auth/requestKind";
import {
  hasOrganizationBlockedSession,
  SESSION_EXPIRED_ERROR,
} from "./lib/authTokenState";
import { ONBOARDING_PATH } from "./lib/auth/onboarding";

const excludedPrefixes = [
  "/_next/",
  "/favicon.ico",
  "/opengraph-image.jpg",
  "/opengraph-image.png",
  "/assets/",
  "/fonts/",
];

const fullyPublicPrefixes = [
  "/forgot-password",
  // ORG-205 accept-invite page. Public so the token in the path is never
  // copied into a /sign-in?callbackUrl= redirect.
  "/invite",
  // Microsoft and company SSO: /api/sso/start sets the bind cookie and leaves
  // for the backend; /sso/complete finishes the sign-in. Both run signed out.
  "/api/sso",
  "/sso",
  "/proposal-view",
  "/vendor-response",
  "/api/vendor-responses",
  // /api/metadata is deliberately NOT here. It server-side fetches a
  // caller-supplied URL, so leaving it unauthenticated made it an open SSRF
  // proxy reachable by anyone. The route enforces its own session check too.
  "/api/proposals",
];

const handleAuthenticatedRequest = (
  request: NextAuthRequest,
  _event: NextFetchEvent,
): ReturnType<NextProxy> => {
  void _event;
  const { pathname } = request.nextUrl;
  const sessionExpired =
    request.auth?.authError ===
    SESSION_EXPIRED_ERROR;
  const backendAccessExpired =
    request.auth?.backendAccessExpired === true;

  // --- ORGANIZATION PAUSED BY RFPILOT ---
  // The block ended this session. The exit route removes the cookie and the
  // message is the page that request ends on, so only a request that shows
  // its answer may go there. The sign-in and sign-up pages stay reachable.
  if (
    hasOrganizationBlockedSession(
      request.auth as Record<string, unknown> | null,
    ) &&
    pathname !== "/sign-in" &&
    pathname !== "/sign-up"
  ) {
    // A server action is a fetch that cannot follow a redirect to a page.
    // Answer the way a redirecting action does, and the browser goes there.
    if (request.headers.has("next-action")) {
      return new NextResponse(null, {
        headers: {
          "x-action-redirect": `${ORGANIZATION_BLOCKED_SIGN_OUT_PATH};replace`,
          "Cache-Control": "no-store",
        },
      });
    }
    // A page load: 303, so a posted form arrives at the exit as a GET.
    if (isDocumentNavigation(request.method, request.headers)) {
      return NextResponse.redirect(
        new URL(ORGANIZATION_BLOCKED_SIGN_OUT_PATH, request.url),
        303,
      );
    }
    // Anything else (a background fetch, a prefetch, a router request) is
    // refused and the cookie is left alone: a redirect here would sign the
    // member out where nobody sees the message, and a fetch would read the
    // redirected answer as success. The router turns this refusal of a click
    // into a page load of the same address, which takes the branch above.
    return NextResponse.json(
      {
        success: false,
        code: ORGANIZATION_BLOCKED_CODE,
        message: ORGANIZATION_BLOCKED_MESSAGE,
      },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  // --- OAUTH CALLBACK HANDLING ---
  if (pathname === "/auth/callback") {
    if (!request.auth?.user || sessionExpired) {
      return NextResponse.redirect(new URL("/sign-in", request.url));
    }
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  // --- ROOT PATH REDIRECT ---
  if (pathname === "/") {
    return NextResponse.redirect(
      new URL(
        request.auth?.user && !sessionExpired ? "/dashboard" : "/sign-in",
        request.url,
      ),
    );
  }

  // --- AUTHENTICATED USER ON AUTH PAGES ---
  if (
    request.auth?.user &&
    !sessionExpired &&
    (pathname === "/sign-in" || pathname === "/sign-up")
  ) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }
  if (pathname === "/sign-in" || pathname === "/sign-up") {
    return NextResponse.next();
  }

  if (
    request.auth?.user &&
    !sessionExpired &&
    backendAccessExpired &&
    (request.method === "GET" || request.method === "HEAD")
  ) {
    const refreshUrl = new URL("/api/auth/refresh-session", request.url);
    refreshUrl.searchParams.set(
      "returnTo",
      `${pathname}${request.nextUrl.search}`,
    );
    return NextResponse.redirect(refreshUrl);
  }

  // --- UNAUTHENTICATED USER ON PROTECTED ROUTES ---
  if (!request.auth?.user || sessionExpired) {
    // An API call made by a fetch cannot show a sign-in page: a redirect made
    // it read the sign-in HTML as a 200 answer. Refuse it as JSON instead. An
    // API address opened in the tab (an attachment link) still goes to sign-in.
    if (
      pathname.startsWith("/api/") &&
      !isDocumentNavigation(request.method, request.headers)
    ) {
      return NextResponse.json(
        {
          success: false,
          code: sessionExpired ? "SESSION_EXPIRED" : "UNAUTHENTICATED",
          message: "Sign in to continue.",
        },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }
    const url = new URL("/sign-in", request.url);
    url.searchParams.set("callbackUrl", `${pathname}${request.nextUrl.search}`);
    if (sessionExpired) url.searchParams.set("reason", "session-expired");
    return NextResponse.redirect(url);
  }

  // --- NEW ORGANIZATION: ONBOARDING ---
  // Page loads only; server actions and API routes keep working underneath.
  if (
    request.auth.needsOnboarding === true &&
    pathname !== ONBOARDING_PATH &&
    !pathname.startsWith("/api/") &&
    request.method === "GET" &&
    !request.headers.has("next-action")
  ) {
    return NextResponse.redirect(new URL(ONBOARDING_PATH, request.url));
  }

  return NextResponse.next();
};

const withAuth = auth(handleAuthenticatedRequest);

export function proxy(request: NextRequest, event: NextFetchEvent) {
  const { pathname } = request.nextUrl;
  if (
    pathname.startsWith("/api/auth/") ||
    excludedPrefixes.some((prefix) => pathname.startsWith(prefix)) ||
    fullyPublicPrefixes.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    )
  ) {
    return NextResponse.next();
  }
  return withAuth(request, event);
}

export const config = {
  matcher: [
    "/((?!_next/|favicon.ico|opengraph-image.jpg|opengraph-image.png|assets/|fonts/).*)",
  ],
};

export default proxy;
