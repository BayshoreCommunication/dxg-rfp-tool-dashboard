"use client";

import Image from "next/image";
import Link from "next/link";
import { AuthCarousel } from "./AuthCarousel";
import { useEffect, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";

/* The full-window split used by every (auth) page: the form on one half, the
   product slideshow on the other (light sky blue), lg and up. Below lg there is
   one column: the form alone, under the logo.

   "sign-in" (sign-in, the invitation, the company sign-in return, the setup
   wizard): a slim top bar across the window (logo, `headerAction`), then the
   form on the left on a light grey panel and the slideshow on the right, both
   inside a rounded frame. "sign-up": the slideshow on the left, full height,
   with the logo above it; the form on the right on white, with `headerAction`
   at its top right.

   `width="wide"` gives the form 480 px instead of 368 (the setup wizard pairs
   short fields side by side); with `fit` the form's panel also takes 56% of
   the frame, so the pairs keep their room on a 1024 px screen.

   `fit` (the setup wizard, "sign-in" only) sizes the page to the window on a
   laptop or desktop screen: the page itself never scrolls, and a form taller
   than its panel scrolls inside it while `footer` (the step's buttons) stays in
   view under it. That applies under the `fit:` variant (globals.css): a window
   at least 1024 px wide and at least 520 px tall. The slideshow needs about
   700 px of height, so in a shorter window it is left out and the form has the
   frame to itself. In a window under 520 px tall, and below lg, the page
   scrolls as usual and `footer` simply follows the form. */
const Wordmark = ({ size = "md" }: { size?: "md" | "lg" }) => (
  <span className="flex items-center gap-2.5 text-navy">
    <Image
      src="/assets/logo/rfpilot-primary-logo.png"
      alt=""
      width={size === "lg" ? 34 : 30}
      height={size === "lg" ? 34 : 30}
      className={size === "lg" ? "h-[34px] w-[34px]" : "h-[30px] w-[30px]"}
      priority
    />
    <span className={`${size === "lg" ? "text-2xl" : "text-xl"} font-semibold tracking-tight`}>RFPilot</span>
  </span>
);

export const AuthSplitShell = ({
  variant,
  headerAction,
  width = "narrow",
  fit = false,
  footer,
  children,
}: {
  variant: "sign-in" | "sign-up";
  headerAction?: ReactNode;
  width?: "narrow" | "wide";
  fit?: boolean;
  footer?: ReactNode;
  children: ReactNode;
}) => {
  const form = (
    <div className={`mx-auto w-full ${width === "wide" ? "max-w-[480px]" : "max-w-[368px]"} ${fit ? "fit:flex fit:min-h-0 fit:flex-col" : ""}`}>
      {/* The padding leaves room for the fields' focus rings inside the scrolling box. */}
      {fit ? <div className="fit:-mx-2 fit:min-h-0 fit:overflow-y-auto fit:px-2 fit:pb-1">{children}</div> : children}
      {footer}
    </div>
  );

  if (variant === "sign-in") {
    return (
      <div className={`flex min-h-screen flex-col bg-white text-navy ${fit ? "fit:h-dvh fit:min-h-0" : ""}`}>
        <header className="flex min-h-16 shrink-0 flex-wrap items-center justify-between gap-3 px-6">
          <Link href="/sign-in" aria-label="RFPilot">
            <Wordmark />
          </Link>
          {headerAction ? <div className="text-sm text-gray">{headerAction}</div> : null}
        </header>
        <main className={`flex flex-1 px-4 pb-4 sm:px-6 sm:pb-6 ${fit ? "fit:min-h-0" : ""}`}>
          <div className="flex flex-1 overflow-hidden rounded-2xl">
            <section className={`flex min-w-0 flex-1 flex-col justify-center bg-[#f4f7fa] px-6 py-12 ${fit ? "lg:w-[56%] fit:py-6" : "lg:w-1/2"}`}>
              {form}
            </section>
            <section
              className={`hidden min-w-0 items-center justify-center bg-brand-muted py-12 lg:flex ${fit ? "lg:w-[44%] fit:py-6 [@media(max-height:699px)]:hidden" : "lg:w-1/2"}`}
            >
              <AuthCarousel />
            </section>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-white text-navy">
      <section className="hidden min-w-0 flex-col bg-brand-muted pb-8 pt-5 lg:flex lg:w-1/2">
        <Link href="/sign-in" aria-label="RFPilot" className="flex h-11 items-center self-start px-7">
          <Wordmark />
        </Link>
        <div className="flex flex-1 items-center">
          <AuthCarousel />
        </div>
        <p className="text-center text-sm text-gray">Built for AV production and event teams</p>
      </section>
      <section className="flex min-w-0 flex-1 flex-col px-6 pb-10 pt-5 lg:w-1/2">
        {headerAction ? (
          <div className="flex min-h-11 flex-wrap items-center justify-end gap-3 text-sm text-gray">{headerAction}</div>
        ) : null}
        <div className="flex flex-1 items-center justify-center py-8">{form}</div>
      </section>
    </div>
  );
};

/* The logo and name over a centred sign-up heading. */
export const AuthBrandMark = () => (
  <div className="mb-[18px] flex justify-center">
    <Wordmark size="lg" />
  </div>
);

/* `compact`, on the heading, the error and the field, tightens the spacing on a laptop or
   desktop screen (lg and up) for a form that has to fit the window. Text sizes for labels and
   fields do not change, and nothing changes below lg. */
export const AuthHeading = ({
  title,
  subtitle,
  compact = false,
  align = "start",
}: {
  title: string;
  subtitle?: ReactNode;
  compact?: boolean;
  // "center": the sign-up form, under the logo.
  align?: "start" | "center";
}) => {
  const alignment = align === "center" ? "text-center" : "text-center lg:text-left";
  return (
    <>
      <h1 className={`mb-2 text-[28px] font-medium leading-tight tracking-tight text-navy ${alignment} ${compact ? "lg:text-[26px]" : ""}`}>
        {title}
      </h1>
      {subtitle ? (
        <p className={`mb-8 text-[15px] leading-normal text-gray ${alignment} ${compact ? "lg:mb-5" : ""}`}>
          {subtitle}
        </p>
      ) : (
        <div className={compact ? "mb-5" : "mb-8"} />
      )}
    </>
  );
};

/* `revealKey` is for a form that scrolls inside its card (the setup wizard): the alert sits at
   the top of the scrolling box, so a submit that fails while the form is scrolled down would
   change nothing on screen. With a key, the alert is scrolled into view when the message appears
   and again each time the key changes (the same message, refused again). Keyboard focus is not
   moved. */
export const AuthError = ({ message, compact = false, revealKey }: { message: string; compact?: boolean; revealKey?: number }) => {
  const alert = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (revealKey === undefined || !message) return;
    const reduced = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    alert.current?.scrollIntoView?.({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
  }, [message, revealKey]);
  return message ? (
    <div
      ref={alert}
      role="alert"
      className={`mb-6 rounded-lg border border-red-100/50 bg-red-50 p-4 text-center text-sm font-medium text-red-600 ${compact ? "lg:mb-4 lg:p-3" : ""}`}
    >
      {message}
    </div>
  ) : null;
};

export const AuthField = ({
  label,
  icon,
  trailing,
  id,
  compact = false,
  ...input
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  icon?: ReactNode;
  trailing?: ReactNode;
  id: string;
  compact?: boolean;
}) => (
  <div className="group">
    <label htmlFor={id} className={`mb-2 block text-sm font-medium text-navy-light ${compact ? "lg:mb-1.5" : ""}`}>
      {label}
    </label>
    <div className="relative flex items-center overflow-hidden rounded-lg border border-[#dfe1e3] bg-white transition-colors focus-within:border-primary focus-within:ring-3 focus-within:ring-primary/20 hover:border-gray-300 has-[:disabled]:opacity-80">
      {icon ? (
        <div className="pl-3.5 pr-1 text-gray-400 transition-colors group-focus-within:text-primary">
          {icon}
        </div>
      ) : null}
      <input
        id={id}
        {...input}
        className={`h-11 w-full bg-transparent px-3.5 text-[15px] text-navy outline-none placeholder:text-gray-muted disabled:cursor-not-allowed ${compact ? "min-w-0" : ""}`}
      />
      {trailing}
    </div>
  </div>
);

const primaryClass =
  "flex h-11 w-full cursor-pointer items-center justify-center rounded-lg bg-brand-dark text-[15px] font-medium text-white transition-colors hover:bg-brand-dark/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-70";

/* The primary button's look for a link (back to log in, and the like). */
export const authPrimaryLinkClass = primaryClass;

/* A quieter full-width button under the primary one ("Skip for now"). */
export const authSecondaryButtonClass =
  "flex h-11 w-full cursor-pointer items-center justify-center rounded-lg border border-[#dfe1e3] bg-white text-[15px] font-medium text-navy transition-colors hover:bg-gray-panel focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-60";

export const AuthPrimaryButton = ({
  children,
  className = "",
  ...button
}: ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button {...button} className={`${primaryClass} ${className}`}>
    {children}
  </button>
);

export const AuthDivider = () => (
  <p className="my-4 text-center text-[13px] uppercase tracking-[0.06em] text-gray">or</p>
);

export const GoogleButton = ({
  onClick,
  disabled,
  label = "Continue with Google",
  spacing = "mb-8",
}: {
  onClick: () => void;
  disabled?: boolean;
  label?: string;
  spacing?: string;
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className={`${spacing} flex h-11 w-full cursor-pointer items-center justify-center gap-2.5 rounded-lg border border-[#dfe1e3] bg-white text-[15px] font-medium text-navy transition-colors hover:bg-gray-panel disabled:opacity-70`}
  >
    <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.63h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.8Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.88-3c-1.07.72-2.45 1.14-4.06 1.14-3.13 0-5.78-2.11-6.72-4.95H1.27v3.09A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.28a7.21 7.21 0 0 1 0-4.56V6.63H1.27a12 12 0 0 0 0 10.74l4.01-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.63l4.01 3.09C6.22 6.88 8.87 4.77 12 4.77Z"
      />
    </svg>
    <span>{label}</span>
  </button>
);

const providerButtonClass =
  "mb-3 flex h-11 w-full cursor-pointer items-center justify-center gap-2.5 rounded-lg border border-[#dfe1e3] bg-white text-[15px] font-medium text-navy transition-colors hover:bg-gray-panel aria-disabled:pointer-events-none aria-disabled:opacity-70";

const MicrosoftLogo = () => (
  <svg className="h-[18px] w-[18px]" viewBox="0 0 21 21" aria-hidden="true">
    <rect x="1" y="1" width="9" height="9" fill="#F25022" />
    <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
    <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
    <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
  </svg>
);

/* "Continue with Microsoft" is a plain link to /api/sso/start?kind=microsoft
   (not a NextAuth provider): that route sets the bind cookie and leaves for
   the backend, which talks to Microsoft. */
export const MicrosoftButton = ({
  href,
  disabled,
  label = "Continue with Microsoft",
}: {
  href: string;
  disabled?: boolean;
  label?: string;
}) => (
  <a
    href={disabled ? undefined : href}
    aria-disabled={disabled || undefined}
    role={disabled ? "link" : undefined}
    className={providerButtonClass}
  >
    <MicrosoftLogo />
    <span>{label}</span>
  </a>
);
