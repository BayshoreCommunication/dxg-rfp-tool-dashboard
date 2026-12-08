"use client";

import { ArrowRight, ChevronLeft, ChevronRight, FileText, Mic, Pause, Play, Sparkles, Check } from "lucide-react";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";

/* The product slideshow beside the sign-in and sign-up forms (lg and up only).
   One slide is in the middle and the next peeks in from the side; it moves on by
   itself every few seconds, with arrows, a pause button and dots. It stops while
   the pointer or keyboard focus is inside it, and it never moves or types on its
   own when the visitor asks for reduced motion. The pictures are drawings, hidden
   from screen readers: each slide is announced by its label and title. */

const INTERVAL_MS = 6000;
const TYPE_MS = 45;
export const AUTH_CAROUSEL_PROMPT =
  "Draft a proposal for our leadership summit with a 5 × 3 m LED wall and two breakout rooms";

type Slide = { label: string; title: string; picture: (typed: string) => ReactNode };

const Chip = ({ children, strong = false }: { children: ReactNode; strong?: boolean }) => (
  <span
    className={`rounded-full px-3 py-1.5 text-[13px] ${
      strong ? "bg-brand-light font-semibold text-navy" : "bg-white/15 text-white"
    }`}
  >
    {children}
  </span>
);

const Bar = ({ width, tone = "gray" }: { width: string; tone?: "gray" | "blue" }) => (
  <div className={`h-2 rounded ${tone === "blue" ? "bg-brand/25" : "bg-gray-border"}`} style={{ width }} />
);

const SLIDES: Slide[] = [
  {
    label: "Ask RFPilot",
    title: "Build with AI, from first brief to proposal",
    picture: (typed) => (
      <div className="relative h-full">
        <div className="absolute bottom-0 right-[4%] top-5 flex w-[50%] flex-col gap-2.5 rounded-t-[10px] bg-white px-4 py-4">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate whitespace-nowrap text-[13px] font-semibold text-navy">Proposal draft</span>
            {/* Left out in a narrow slideshow (the setup wizard on a 1024 px screen), where it would wrap. */}
            <span className="shrink-0 whitespace-nowrap rounded-full bg-brand-muted px-2 py-0.5 text-[11px] font-semibold text-brand-dark @max-[460px]:hidden">
              Needs review
            </span>
          </div>
          <Bar width="78%" tone="blue" />
          <Bar width="92%" />
          <Bar width="64%" />
          <div className="mt-1" />
          <Bar width="70%" tone="blue" />
          <Bar width="86%" />
          <Bar width="56%" />
          <p className="mt-1 text-[11px] text-gray">Sources: venue specs, p. 3 and 7</p>
        </div>
        <div className="absolute left-[4%] top-16 flex w-[58%] flex-col gap-2.5 rounded-[14px] border border-white/70 bg-white/95 px-4 pb-3 pt-3.5 shadow-[0_18px_40px_-12px_rgba(0,105,160,0.55)]">
          <div className="flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-brand" strokeWidth={1.8} />
            <span className="text-xs font-semibold text-brand-dark">Ask RFPilot</span>
          </div>
          <p className="min-h-[66px] text-[15px] leading-[1.45] text-navy">
            {typed}
            <span className="ml-0.5 inline-block h-[17px] w-0.5 animate-pulse bg-brand align-[-3px] motion-reduce:animate-none" />
          </p>
          <div className="flex items-center justify-between text-gray-muted">
            <Mic className="h-4 w-4" strokeWidth={1.8} />
            <span className="flex h-[26px] w-[26px] items-center justify-center rounded-lg bg-brand-dark">
              <ArrowRight className="h-3.5 w-3.5 text-white" strokeWidth={2} />
            </span>
          </div>
        </div>
      </div>
    ),
  },
  {
    label: "Start from your files",
    title: "Upload a brief or venue specs and get the requirements",
    picture: () => (
      <div className="flex h-full flex-col gap-3.5 px-6 py-5">
        <div className="flex items-center gap-3 rounded-[10px] bg-white px-3.5 py-3 text-navy">
          <FileText className="h-5 w-5 shrink-0 text-brand" strokeWidth={1.8} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">Leadership_Summit_brief.pdf</p>
            <div className="mt-1.5 h-1 rounded bg-brand-muted">
              <div className="h-1 w-full rounded bg-brand" />
            </div>
          </div>
          <Check className="h-5 w-5 shrink-0 text-brand" strokeWidth={2.2} />
        </div>
        <p className="text-[13px] text-brand-muted">Requirements found</p>
        <div className="flex flex-wrap gap-2">
          <Chip>Venue &amp; dates</Chip>
          <Chip>General session audio</Chip>
          <Chip strong>LED wall</Chip>
          <Chip>Breakout rooms</Chip>
          <Chip>Livestream</Chip>
          <Chip>Stage lighting</Chip>
        </div>
      </div>
    ),
  },
  {
    label: "Plan the budget",
    title: "See investment guidance before you send",
    picture: () => (
      <div className="h-full px-6 pt-5">
        <div className="flex h-full flex-col gap-3 rounded-t-[10px] bg-white px-4 py-4 text-navy">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">Proposal · General session</span>
            <span className="rounded-full bg-brand-muted px-2.5 py-0.5 text-xs font-semibold text-brand-dark">Draft</span>
          </div>
          {[
            ["Audio", "Line array package", "70px"],
            ["Video", "LED wall, 5 × 3 m", "56px"],
            ["Lighting", "Stage wash and key light", "62px"],
            ["Crew", "Show caller, A1, V1", "48px"],
          ].map(([area, item, width]) => (
            <div key={area} className="flex items-center gap-3 text-[13px]">
              <span className="w-16 shrink-0 text-gray">{area}</span>
              <span className="min-w-0 flex-1 truncate">{item}</span>
              <span className="h-2 shrink-0 rounded bg-gray-border" style={{ width }} />
            </div>
          ))}
        </div>
      </div>
    ),
  },
  {
    label: "Stay in control",
    title: "AI drafts. Your team reviews and sends.",
    picture: () => (
      <div className="flex h-full items-start px-6 py-5">
        <div className="flex w-full flex-col gap-2.5 rounded-xl bg-white px-4 py-4 text-navy">
          <div className="flex items-center gap-2">
            <Sparkles className="h-[18px] w-[18px] text-brand" strokeWidth={1.8} />
            <span className="text-[13px] font-semibold text-brand-dark">Suggestion</span>
          </div>
          <p className="text-[15px] leading-snug">Add a confidence monitor for the keynote stage.</p>
          <p className="text-xs text-gray">Source: venue specs, page 7 · Stage</p>
          <div className="mt-1 flex gap-2 text-[13px]">
            <span className="rounded-lg bg-brand-dark px-3.5 py-1.5 font-medium text-white">Accept</span>
            <span className="rounded-lg border border-gray-border px-3.5 py-1.5">Edit</span>
            <span className="px-3.5 py-1.5 text-gray">Dismiss</span>
          </div>
        </div>
      </div>
    ),
  },
];

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";
const reducedQuery = () =>
  typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(REDUCED_QUERY) : null;
const subscribeReduced = (onChange: () => void) => {
  const query = reducedQuery();
  query?.addEventListener?.("change", onChange);
  return () => query?.removeEventListener?.("change", onChange);
};
const useReducedMotion = () =>
  useSyncExternalStore(subscribeReduced, () => reducedQuery()?.matches ?? false, () => false);

const controlClass =
  "flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-navy transition-colors hover:bg-white/60 focus-visible:outline-2 focus-visible:outline-brand disabled:cursor-default disabled:text-gray-muted disabled:hover:bg-transparent";

export const AuthCarousel = () => {
  const [index, setIndex] = useState(0);
  const reduced = useReducedMotion();
  // Until the visitor presses play or pause, reduced motion means paused.
  const [userPaused, setUserPaused] = useState<boolean | null>(null);
  const paused = userPaused ?? reduced;
  // Pointer or keyboard focus inside the slideshow holds it still.
  const [held, setHeld] = useState(false);
  const [chars, setChars] = useState(0);

  useEffect(() => {
    if (paused || held) return;
    const timer = setInterval(() => {
      setIndex((current) => (current + 1) % SLIDES.length);
      setChars(0);
    }, INTERVAL_MS);
    return () => clearInterval(timer);
  }, [paused, held]);

  useEffect(() => {
    if (reduced || index !== 0 || chars >= AUTH_CAROUSEL_PROMPT.length) return;
    const timer = setTimeout(() => setChars((count) => count + 1), TYPE_MS);
    return () => clearTimeout(timer);
  }, [reduced, index, chars]);

  const go = (next: number) => {
    setIndex(next);
    setChars(0);
  };
  const typed = reduced ? AUTH_CAROUSEL_PROMPT : AUTH_CAROUSEL_PROMPT.slice(0, chars);

  return (
    <section
      aria-roledescription="carousel"
      aria-label="What you can do with RFPilot"
      className="@container flex w-full flex-col items-center gap-9"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setHeld(false);
      }}
    >
      <p className="max-w-[420px] px-6 text-center text-[22px] leading-[1.35] text-navy">
        From the first brief to vendor responses, in one place
      </p>

      <div className="w-full overflow-hidden [--card:min(560px,calc(100cqw-64px))]">
        <div
          aria-live={paused || held ? "polite" : "off"}
          className="flex gap-6 pl-[calc(50%-var(--card)/2)] transition-transform duration-[600ms] ease-[cubic-bezier(.22,.8,.24,1)] motion-reduce:transition-none"
          style={{ transform: `translateX(calc(${-index} * (var(--card) + 24px)))` }}
        >
          {SLIDES.map((slide, slideIndex) => {
            const current = slideIndex === index;
            return (
              <article
                key={slide.label}
                aria-roledescription="slide"
                aria-label={`${slideIndex + 1} of ${SLIDES.length}`}
                aria-hidden={!current}
                inert={!current}
                className={`flex h-[360px] w-[var(--card)] shrink-0 flex-col items-center overflow-hidden rounded-[18px] border bg-white px-6 pt-6 text-center transition-[opacity,border-color] duration-400 ${
                  current ? "border-brand opacity-100" : "border-brand/25 opacity-50"
                }`}
              >
                <p className="text-sm text-gray">{slide.label}</p>
                <p className="mt-1.5 text-[19px] font-medium leading-snug text-navy">{slide.title}</p>
                <div aria-hidden="true" className="mt-[22px] w-full flex-1 overflow-hidden rounded-t-xl bg-brand-dark text-left">
                  {slide.picture(slideIndex === 0 ? typed : "")}
                </div>
              </article>
            );
          })}
        </div>
      </div>

      <div className="flex items-center gap-3.5">
        <button type="button" aria-label="Previous slide" onClick={() => go(index - 1)} disabled={index === 0} className={controlClass}>
          <ChevronLeft className="h-[18px] w-[18px]" strokeWidth={2} />
        </button>
        <button
          type="button"
          aria-label={paused ? "Play slideshow" : "Pause slideshow"}
          onClick={() => setUserPaused(!paused)}
          className={controlClass}
        >
          {paused ? <Play className="h-4 w-4 fill-current" /> : <Pause className="h-4 w-4 fill-current" />}
        </button>
        <div className="flex gap-1.5">
          {SLIDES.map((slide, slideIndex) => (
            <button
              key={slide.label}
              type="button"
              aria-label={`Go to slide ${slideIndex + 1}: ${slide.label}`}
              aria-current={slideIndex === index ? "true" : undefined}
              onClick={() => go(slideIndex)}
              className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-brand"
            >
              <span
                className={`h-2 w-2 rounded-full transition-colors ${slideIndex === index ? "bg-navy" : "bg-brand/35"}`}
              />
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-label="Next slide"
          onClick={() => go(index + 1)}
          disabled={index === SLIDES.length - 1}
          className={controlClass}
        >
          <ChevronRight className="h-[18px] w-[18px]" strokeWidth={2} />
        </button>
      </div>
    </section>
  );
};

export default AuthCarousel;
