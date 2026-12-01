// Moves the planner to a wizard field that still needs an answer: scrolls it
// into view below the fixed mobile header and puts keyboard focus on its
// control. Used when a step's Continue fails validation and when a validation
// summary item is clicked.
//
// Steps already mark a missing field once `showErrors` is on (a red border, an
// inline message, or aria-invalid). This module reads those markers from the
// DOM so every step gets the behaviour without its own field registry.

const FOCUSABLE =
  'input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Field-help icons sit inside labels; focusing them would land on "Ask AI",
// not on the field.
const IGNORED_CONTROLS = '[aria-label="About this field"], [aria-label="Ask AI about this field"]';

const ERROR_MARKERS = [
  '[aria-invalid="true"]',
  '[class*="border-danger-strong"]',
  '[class*="border-red-500"]',
  'p[class*="text-danger-strong"]',
].join(", ");

const LABEL_CANDIDATES = "label, legend, p, span, h3, h4";

export const prefersReducedMotion = (): boolean =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const normalize = (value: string) =>
  value
    .replace(/\*/g, " ")
    .replace(/\(\s*required\s*\)/gi, " ")
    .replace(/[^a-z0-9]+/gi, " ")
    .trim()
    .toLowerCase();

const isUsable = (element: Element): element is HTMLElement =>
  element instanceof HTMLElement && !element.matches(IGNORED_CONTROLS) && !element.closest("[hidden], [aria-hidden='true']");

const firstControlIn = (container: Element): HTMLElement | null =>
  [...container.querySelectorAll(FOCUSABLE)].find(isUsable) ?? null;

/** The control a label names: htmlFor, aria-labelledby, or the nearest one below it. */
const controlForLabel = (label: HTMLElement): HTMLElement | null => {
  const forId = label.getAttribute("for");
  const byFor = forId ? document.getElementById(forId) : null;
  if (byFor && isUsable(byFor)) return byFor;
  const labelled = label.id
    ? document.querySelector(`[aria-labelledby~="${label.id.replace(/["\\]/g, "\\$&")}"]`)
    : null;
  if (labelled) {
    if (labelled.matches(FOCUSABLE) && isUsable(labelled)) return labelled;
    const inner = firstControlIn(labelled);
    if (inner) return inner;
  }
  let scope: HTMLElement | null = label.parentElement;
  for (let depth = 0; scope && depth < 4; depth += 1, scope = scope.parentElement) {
    const control = firstControlIn(scope);
    if (control) return control;
  }
  return null;
};

/** The field a validation-summary item names, matched against visible labels. */
const fieldForIssue = (root: HTMLElement, issue: string): HTMLElement | null => {
  const wanted = normalize(issue);
  if (!wanted) return null;
  let best: { element: HTMLElement; score: number } | null = null;
  for (const element of root.querySelectorAll<HTMLElement>(LABEL_CANDIDATES)) {
    if (element.closest("[data-validation-summary]")) continue;
    const text = normalize(element.textContent ?? "");
    if (!text || text.length > 200) continue;
    // Exact label first, then an issue that extends the label ("Vendor
    // questions due date" for "Vendor Questions Due"), then the reverse.
    const score = text === wanted ? 3 : wanted.startsWith(text) && text.length >= 4 ? 2 : text.startsWith(wanted) ? 1 : 0;
    if (score && (!best || score > best.score)) best = { element, score };
    if (best?.score === 3) break;
  }
  return best ? controlForLabel(best.element) : null;
};

/** The first field the step currently marks as invalid, in reading order. */
const firstMarkedField = (root: HTMLElement): HTMLElement | null => {
  for (const marker of root.querySelectorAll<HTMLElement>(ERROR_MARKERS)) {
    if (marker.closest("[data-validation-summary], [aria-hidden='true'], [hidden]")) continue;
    if (marker.matches(FOCUSABLE) && isUsable(marker)) return marker;
    const container = marker.closest<HTMLElement>("[data-assistant-field-key]") ?? marker.parentElement;
    const control = container ? firstControlIn(container) : null;
    if (control) return control;
  }
  return null;
};

/** Height of the fixed top bar (mobile only; zero on desktop), plus breathing room. */
const topOffset = (): number => {
  const main = document.querySelector("main");
  const padding = main ? parseFloat(window.getComputedStyle(main).paddingTop) : 0;
  return (Number.isFinite(padding) ? padding : 0) + 16;
};

/**
 * Scroll to and focus a wizard field. With `issue`, the field that summary
 * item names; otherwise (or when no label matches) the first marked field.
 * Returns the focused control, or null when nothing could be found.
 */
export const focusInvalidField = (root: HTMLElement | null, issue?: string): HTMLElement | null => {
  if (!root) return null;
  const control = (issue ? fieldForIssue(root, issue) : null) ?? firstMarkedField(root);
  if (!control) return null;
  const container = control.closest<HTMLElement>("[data-assistant-field-key]") ?? control.parentElement ?? control;
  // scroll-margin keeps the field clear of the fixed header in whichever
  // container actually scrolls.
  container.style.scrollMarginTop = `${topOffset()}px`;
  container.scrollIntoView?.({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
  control.focus({ preventScroll: true });
  return control;
};
