"use client";

import { completeSsoSignInAction } from "@/app/actions/auth";
import { ssoErrorMessage } from "@/lib/auth/sso";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AuthError, AuthHeading, AuthSplitShell, authPrimaryLinkClass } from "./AuthShell";

type Navigate = (path: string) => void;
const replaceLocation: Navigate = (path) => window.location.replace(path);

/* D3: the backend's SSO callback lands here with ?handoff=. Trade it for a
   session once (the handoff is single use), then go to the dashboard. A
   Microsoft sign-in that needs our second factor continues on the sign-in
   page's code step, exactly like Google. */
const SsoCompletePage = ({
  handoff,
  errorCode,
  navigate = replaceLocation,
}: {
  handoff?: string;
  errorCode?: string;
  navigate?: Navigate;
}) => {
  const [error, setError] = useState(() =>
    errorCode ? ssoErrorMessage(errorCode) : !handoff ? ssoErrorMessage("SSO_HANDOFF_INVALID") : "",
  );
  // Strict Mode runs effects twice in development; the handoff only works once.
  const started = useRef(false);

  useEffect(() => {
    if (started.current || !handoff || errorCode) return;
    started.current = true;
    // Keep the handoff out of history and anything that records URLs.
    window.history.replaceState(null, "", "/sso/complete");
    completeSsoSignInAction(handoff)
      .then((result) => {
        if (result.success) navigate("/dashboard");
        else if (result.twoFactor) navigate("/sign-in?step=two-factor");
        else setError(result.message || ssoErrorMessage(result.code));
      })
      .catch(() => setError(ssoErrorMessage("server_unavailable")));
  }, [handoff, errorCode, navigate]);

  return (
    <AuthSplitShell variant="sign-in">
      {error ? (
        <>
          <AuthHeading title="We couldn't sign you in" />
          <AuthError message={error} />
          <Link href="/sign-in" className={authPrimaryLinkClass}>
            Back to sign in
          </Link>
        </>
      ) : (
        <div role="status" className="flex flex-col items-center gap-4 py-10 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" aria-hidden="true" />
          <p className="text-[15px] text-gray">Signing you in...</p>
        </div>
      )}
    </AuthSplitShell>
  );
};

export default SsoCompletePage;
