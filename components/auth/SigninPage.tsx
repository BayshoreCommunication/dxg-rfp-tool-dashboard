"use client";

import { discoverSignInMethodAction, signInAction } from "@/app/actions/auth";
import type { PendingTwoFactorView } from "@/lib/auth/twoFactor";
import { normalizeSsoEmail, ssoErrorMessage, ssoStartPath } from "@/lib/auth/sso";
import { DEFAULT_SIGNED_IN_PATH, SESSION_EXPIRED_MESSAGE } from "@/lib/auth/callbackUrl";
import { linkedProviderNames, type LinkedProvider } from "@/lib/auth/linkedProvider";
import { Building2, Check, Eye, EyeOff, ShieldCheck } from "lucide-react";
import { signIn } from "next-auth/react";
import Link from "next/link";
import { useState } from "react";
import {
  AuthDivider,
  AuthError,
  AuthField,
  AuthHeading,
  AuthPrimaryButton,
  AuthSplitShell,
  GoogleButton,
  MicrosoftButton,
} from "./AuthShell";
import CompanySignInForm from "./CompanySignInForm";
import TwoFactorStep from "./TwoFactorStep";

type Navigate = (path: string) => void;
const replaceLocation: Navigate = (path) => window.location.replace(path);

/* Email first: "Continue with email" asks the backend whether the email's domain uses
   company SSO, then shows company sign-in or the password form. One email
   field for both. An account made by Google or Microsoft sign-in that never
   chose a password gets "social": its provider buttons instead of a password
   form it can't use. */
type Stage = "email" | "password" | "company" | "social";

/* The buttons for the providers an account is linked to; both when it isn't
   known which. */
const LinkedProviderButtons = ({
  providers,
  onGoogle,
  disabled,
}: {
  providers: LinkedProvider[];
  onGoogle: () => void;
  disabled?: boolean;
}) => {
  const offered = providers.length ? providers : (["google", "microsoft"] as LinkedProvider[]);
  return (
    <div className="mb-6 space-y-3">
      {offered.includes("google") ? (
        <GoogleButton onClick={onGoogle} disabled={disabled} spacing="" />
      ) : null}
      {offered.includes("microsoft") ? (
        <MicrosoftButton href={ssoStartPath({ kind: "microsoft" })} disabled={disabled} />
      ) : null}
    </div>
  );
};

const SigninPage = ({
  authError,
  pendingTwoFactor,
  navigate = replaceLocation,
  callbackUrl = DEFAULT_SIGNED_IN_PATH,
  sessionExpired = false,
}: {
  // ?error= from Auth.js, the backend SSO callback or /api/sso/start.
  authError?: string;
  // A Google or Microsoft sign-in that stopped at 2FA lands here with the
  // step pending.
  pendingTwoFactor?: PendingTwoFactorView | null;
  navigate?: Navigate;
  // Where to go once signed in: ?callbackUrl=, already checked by safeCallbackPath on the page.
  callbackUrl?: string;
  // ?reason=session-expired: say why the member is back on the sign-in page.
  sessionExpired?: boolean;
}) => {
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [stage, setStage] = useState<Stage>("email");
  // Google or Microsoft, when the backend says this account is linked to them.
  const [providers, setProviders] = useState<LinkedProvider[]>([]);
  const [twoFactor, setTwoFactor] = useState<PendingTwoFactorView | null>(
    pendingTwoFactor ?? null,
  );
  const [error, setError] = useState(() => (authError ? ssoErrorMessage(authError) : ""));

  const goToDashboard = () => navigate(callbackUrl);
  // The account chooser opens on the email already typed.
  const continueWithGoogle = () =>
    signIn("google", { callbackUrl }, email ? { login_hint: email } : undefined);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    // Step 2 already has the email, so name only the field that is missing.
    if (!email) {
      setError("Enter your email address.");
      return;
    }
    if (!password) {
      setError("Please enter your password.");
      return;
    }
    setLoading(true);
    setError("");

    try {
      const res = await signInAction(email, password, rememberMe);
      if (res.twoFactor) {
        setPassword("");
        setTwoFactor(res.twoFactor);
      } else if (!res.success) {
        setError(res.message || "Login failed. Please try again.");
        // USE_LINKED_PROVIDER: offer the provider right here, beside the message.
        if (res.providers) setProviders(res.providers);
      } else {
        goToDashboard();
      }
    } catch {
      setError("An error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    const address = normalizeSsoEmail(email);
    if (!address) {
      setError(email.trim() ? "Enter a valid email address." : "Enter your email address.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await discoverSignInMethodAction(address);
      if (!res.success) {
        setError(res.message);
        return;
      }
      setEmail(address);
      setProviders(res.providers ?? []);
      setStage(res.method);
    } catch {
      // Can't tell: the password form still works, and company sign-in is a click away.
      setEmail(address);
      setStage("password");
    } finally {
      setLoading(false);
    }
  };

  const changeEmail = () => {
    setStage("email");
    setProviders([]);
    setPassword("");
    setError("");
  };

  const leaveTwoFactor = () => {
    setTwoFactor(null);
    setError("");
    // Drop ?step=two-factor left by the Google or Microsoft round trip.
    if (window.location.search) window.history.replaceState(null, "", "/sign-in");
  };

  if (twoFactor) {
    return (
      <AuthSplitShell variant="sign-in">
        <TwoFactorStep
          pending={twoFactor}
          onCancel={leaveTwoFactor}
          onSignedIn={goToDashboard}
          accountLabel={email || undefined}
        />
      </AuthSplitShell>
    );
  }

  return (
    <AuthSplitShell variant="sign-in">
      <AuthHeading
        title="Log in"
        subtitle="Plan events, send proposals and compare vendor responses."
      />

      <AuthError message={error} />
      {sessionExpired && !error ? (
        <div
          role="status"
          className="mb-6 rounded-lg border border-amber-100 bg-amber-50 p-4 text-center text-sm font-medium text-amber-700"
        >
          {SESSION_EXPIRED_MESSAGE}
        </div>
      ) : null}

      {/* Google and Microsoft are a choice made instead of typing an email;
          once the email has picked password or company sign-in, they go. */}
      {stage === "email" ? (
        <>
          <GoogleButton
            onClick={() => signIn("google", { callbackUrl })}
            disabled={loading}
            spacing="mb-3"
          />
          <MicrosoftButton href={ssoStartPath({ kind: "microsoft" })} />
        </>
      ) : null}

      {stage === "email" ? (
        <form onSubmit={handleContinue} noValidate>
          <div className="mb-4 mt-6">
            <AuthField
              id="sign-in-email"
              label="Email"
              type="email"
              autoComplete="email"
              placeholder="name@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
            />
          </div>
          <AuthPrimaryButton type="submit" disabled={loading}>
            {loading ? "Checking..." : "Continue with email"}
          </AuthPrimaryButton>
          <div className="mt-[18px] text-center">
            <button
              type="button"
              onClick={() => {
                setError("");
                setStage("company");
              }}
              className="cursor-pointer text-sm text-navy underline underline-offset-2 hover:text-brand-dark"
            >
              Log in with company SSO
            </button>
          </div>
        </form>
      ) : null}

      {stage === "social" ? (
        <>
          <div className="mb-6 flex items-start gap-3 rounded-lg border border-gray-border bg-white p-4">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
            <div className="min-w-0 text-[13.5px] font-medium leading-snug text-gray-600">
              <p>
                <span className="break-all font-bold text-gray-900">{email}</span> signs in with{" "}
                {linkedProviderNames(providers)}. Continue with {linkedProviderNames(providers)} to
                get into your account.
              </p>
              <button
                type="button"
                onClick={changeEmail}
                className="mt-1 font-bold text-primary hover:text-blue-500"
              >
                Use a different email
              </button>
            </div>
          </div>
          <LinkedProviderButtons providers={providers} onGoogle={continueWithGoogle} disabled={loading} />
          <p className="mb-6 text-center text-[13px] font-medium text-gray-400">
            Want to sign in with a password too?{" "}
            <Link href="/forgot-password" className="font-bold text-primary hover:text-blue-500">
              Set a password
            </Link>
          </p>
        </>
      ) : null}

      {stage === "password" && providers.length ? (
        <>
          <p className="mb-4 text-center text-[13.5px] font-medium text-gray-500">
            This account is linked to {linkedProviderNames(providers)} sign-in.
          </p>
          <LinkedProviderButtons providers={providers} onGoogle={continueWithGoogle} disabled={loading} />
          <AuthDivider />
        </>
      ) : null}

      {stage === "password" ? (
        <form onSubmit={handleSignIn}>
          <div className="mb-6 space-y-4">
            {/* The chosen email, shown whole: a long address wraps instead of being cut off by
                the input's width. The read-only input stays for screen readers and for
                password managers, which pair the saved password with this username. */}
            <div>
              <label htmlFor="sign-in-email" className="mb-2 block text-sm font-medium text-navy-light">
                Email
              </label>
              <div className="flex items-center rounded-lg border border-[#dfe1e3] bg-white pl-3.5">
                <input
                  id="sign-in-email"
                  type="email"
                  autoComplete="username"
                  value={email}
                  readOnly
                  className="sr-only"
                />
                <span
                  aria-hidden="true"
                  data-testid="sign-in-email-value"
                  className="min-w-0 flex-1 py-[11px] text-[15px] leading-snug text-navy [overflow-wrap:anywhere]"
                >
                  {email}
                </span>
                <button
                  type="button"
                  onClick={changeEmail}
                  className="shrink-0 self-stretch px-4 text-[13px] font-bold text-primary hover:text-blue-500"
                >
                  Change
                </button>
              </div>
            </div>
            <AuthField
              id="sign-in-password"
              label="Password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
              autoFocus
              trailing={
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword(!showPassword)}
                  className="flex items-center justify-center px-4 text-gray-400 transition-colors hover:text-primary focus:outline-none"
                >
                  {showPassword ? (
                    <EyeOff className="h-5 w-5" strokeWidth={2} />
                  ) : (
                    <Eye className="h-5 w-5" strokeWidth={2} />
                  )}
                </button>
              }
            />
          </div>

          {/* Options Row */}
          <div className="mb-6 flex items-center justify-between">
            <label className="group flex cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                className="peer sr-only"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
              />
              <div
                aria-hidden="true"
                className={`flex h-5 w-5 items-center justify-center rounded-[6px] border-[1.5px] transition-all duration-300 peer-focus-visible:ring-2 peer-focus-visible:ring-primary/40 ${
                  rememberMe
                    ? "border-primary bg-primary shadow-[0_2px_8px_rgba(47,198,245,0.3)]"
                    : "border-gray-200 bg-white group-hover:border-gray-300"
                }`}
              >
                <Check
                  className={`h-3 w-3 text-white transition-transform duration-300 ${
                    rememberMe ? "scale-100 opacity-100" : "scale-50 opacity-0"
                  }`}
                  strokeWidth={4}
                />
              </div>
              <span className="select-none text-[13.5px] font-bold text-gray-500 transition-colors group-hover:text-gray-700">
                Remember me
              </span>
            </label>

            <Link
              href="/forgot-password"
              className="text-[13.5px] font-bold text-primary transition-colors hover:text-blue-500"
            >
              Forgot password?
            </Link>
          </div>

          <AuthPrimaryButton type="submit" disabled={loading}>
            {loading ? "Logging in..." : "Log in"}
          </AuthPrimaryButton>
        </form>
      ) : null}

      {stage === "company" ? (
        <>
          <div className="mb-6 flex items-start gap-3 rounded-lg border border-gray-border bg-white p-4">
            <Building2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
            <div className="min-w-0 text-[13.5px] font-medium leading-snug text-gray-600">
              {email ? (
                <p>
                  Your company signs in to RFPilot with single sign-on. Continue as{" "}
                  <span className="break-all font-bold text-gray-900">{email}</span>.
                </p>
              ) : (
                <p>Enter your work email and we&apos;ll take you to your company&apos;s sign-in.</p>
              )}
              <button
                type="button"
                onClick={changeEmail}
                className="mt-1 font-bold text-primary hover:text-blue-500"
              >
                {email ? "Use a different email" : "Other ways to log in"}
              </button>
            </div>
          </div>
          <CompanySignInForm fixedEmail={email || undefined} submitLabel="Continue with company sign-in" />
          <p className="-mt-2 mb-6 text-center text-[13px] font-medium text-gray-400">
            Have an RFPilot password?{" "}
            <button
              type="button"
              onClick={() => setStage("password")}
              className="font-bold text-primary hover:text-blue-500"
            >
              Use a password instead
            </button>
          </p>
        </>
      ) : null}

      <div className="mb-[22px] mt-7 h-px bg-gray-border" />
      <p className="text-center text-sm text-gray">
        Don&apos;t have an account?{" "}
        <Link href="/sign-up" className="font-medium text-navy underline underline-offset-2 hover:text-brand-dark">
          Sign up
        </Link>
      </p>
    </AuthSplitShell>
  );
};

export default SigninPage;
