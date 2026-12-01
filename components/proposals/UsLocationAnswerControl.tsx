"use client";

// The guided question control for `answerType: "us_location"`: one question
// over the venue city and state. The city box suggests places as the planner
// types (an ARIA 1.2 combobox) and the state picker narrows to the states that
// actually have a place with that name. The backend still validates the pair;
// its 422 message is shown by the surrounding card.

import { searchUsCitiesAction, type UsCitySuggestion, type UsLocationAnswer } from "@/app/actions/conversation";
import { US_STATES, usStateCode, usStateName } from "@/lib/usStates";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

export const CITY_SEARCH_DEBOUNCE_MS = 250;

/** "Portland, OR" -> both parts; "Portland" -> city only; junk -> empty. */
export const parseUsLocationText = (text: string | null | undefined): { city: string; state: string } => {
  const value = (text ?? "").trim();
  if (!value) return { city: "", state: "" };
  const comma = value.lastIndexOf(",");
  if (comma > 0) {
    const state = usStateCode(value.slice(comma + 1));
    if (state) return { city: value.slice(0, comma).trim(), state };
  }
  return { city: value, state: "" };
};

/** A submittable `{ city, state }` from "City, ST" text, or null. */
export const usLocationAnswerFromText = (text: string | null | undefined): UsLocationAnswer | null => {
  const parsed = parseUsLocationText(text);
  return parsed.city && parsed.state ? parsed : null;
};

const FIELD_CLASS =
  "min-h-10 w-full min-w-0 rounded-lg border border-control bg-surface px-3 py-2 text-sm text-heading outline-none transition-colors placeholder:text-muted focus:border-focus focus:ring-2 focus:ring-focus disabled:cursor-not-allowed disabled:bg-surface-muted";

export default function UsLocationAnswerControl({
  questionId,
  initialValue,
  busy,
  submitLabel,
  submitClassName,
  skipButton,
  errorId,
  hasError,
  onEditStarted,
  onAnswer,
}: {
  questionId: string;
  /** "City, ST" or "City" from the suggested or saved answer. */
  initialValue: string | null;
  busy: boolean;
  submitLabel: string;
  submitClassName: string;
  skipButton: ReactNode;
  errorId: string;
  hasError: boolean;
  onEditStarted?: () => void;
  onAnswer: (answer: UsLocationAnswer) => void;
}) {
  const initial = parseUsLocationText(initialValue);
  const [city, setCity] = useState(initial.city);
  const [state, setState] = useState(initial.state);
  // Whether the current state came from a single-state match rather than the
  // planner. An automatic pick is dropped when the city stops matching it.
  const [stateAuto, setStateAuto] = useState(false);
  // States with a place named exactly as the city box reads. Null until a
  // lookup answers; an empty list means "not in the list", so all states show.
  const [cityStates, setCityStates] = useState<string[] | null>(null);
  const [suggestions, setSuggestions] = useState<UsCitySuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [lookupFailed, setLookupFailed] = useState(false);
  // The prefilled city is looked up once for its states, but its suggestions
  // must not pop open before the planner touches the box.
  const showSuggestionsRef = useRef(false);
  const requestRef = useRef(0);
  // Read when a lookup answers, so a slow response compares against the
  // current selection rather than the one captured when it was sent.
  const stateRef = useRef(state);
  const stateAutoRef = useRef(stateAuto);
  useEffect(() => {
    stateRef.current = state;
    stateAutoRef.current = stateAuto;
  }, [state, stateAuto]);
  const baseId = useId();
  const cityId = `${baseId}-city-${questionId}`;
  const stateId = `${baseId}-state-${questionId}`;
  const listboxId = `${baseId}-cities-${questionId}`;
  const hintId = `${baseId}-hint-${questionId}`;

  useEffect(() => {
    const query = city.trim();
    const request = ++requestRef.current;
    if (query.length < 2) {
      // Nothing to look up yet: forget the previous city's states and
      // suggestions so they cannot narrow or preselect for a new name.
      const reset = window.setTimeout(() => {
        if (request !== requestRef.current) return;
        setSuggestions([]);
        setCityStates(null);
        setOpen(false);
      }, 0);
      return () => window.clearTimeout(reset);
    }
    const timer = window.setTimeout(() => {
      void searchUsCitiesAction(query, 8).then((result) => {
        if (request !== requestRef.current) return;
        if (!result.success) {
          // A failed lookup must not block the answer: fall back to every state.
          setLookupFailed(true);
          setSuggestions([]);
          setCityStates([]);
          setOpen(false);
          return;
        }
        setLookupFailed(false);
        setSuggestions(result.data.suggestions);
        setActiveIndex(-1);
        setOpen(showSuggestionsRef.current && result.data.suggestions.length > 0);
        const states = result.data.states;
        setCityStates(states);
        const current = stateRef.current;
        if (states.length === 1) {
          if (current !== states[0]) {
            setState(states[0]);
            setStateAuto(true);
          }
        } else if (states.length > 1) {
          if (current && !states.includes(current)) setState("");
        } else if (stateAutoRef.current) {
          setState("");
          setStateAuto(false);
        }
      });
    }, CITY_SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [city]);

  const narrowed = cityStates && cityStates.length > 1 ? cityStates : null;
  const stateOptions = narrowed
    ? narrowed.flatMap((code) => {
        const label = usStateName(code);
        return label ? [{ value: code, label }] : [];
      })
    : US_STATES;
  // A saved or prefilled state stays selectable even when a lookup disagrees,
  // so the select never silently shows a different value than the answer.
  const options = state && !stateOptions.some((option) => option.value === state)
    ? [...stateOptions, { value: state, label: usStateName(state) ?? state }]
    : stateOptions;

  const hint = narrowed
    ? `More than one state has a place called ${city.trim()}. Choose the state.`
    : lookupFailed
      ? "City suggestions are unavailable right now. Type the city and choose its state."
      : null;

  const answer: UsLocationAnswer | null = city.trim() && state ? { city: city.trim(), state } : null;

  const pick = (suggestion: UsCitySuggestion) => {
    onEditStarted?.();
    showSuggestionsRef.current = false;
    setCity(suggestion.city);
    setState(suggestion.state);
    setStateAuto(false);
    setOpen(false);
    setActiveIndex(-1);
  };

  const activeOptionId = open && activeIndex >= 0 ? `${listboxId}-option-${activeIndex}` : undefined;
  const describedBy = [hint ? hintId : "", hasError ? errorId : ""].filter(Boolean).join(" ") || undefined;

  return (
    <form
      className="mt-3 flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (answer && !busy) onAnswer(answer);
      }}
    >
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(11rem,14rem)]">
        <div className="relative min-w-0">
          <label htmlFor={cityId} className="mb-1 block text-xs font-semibold text-body">
            City
          </label>
          <input
            id={cityId}
            type="text"
            role="combobox"
            autoComplete="off"
            aria-autocomplete="list"
            aria-expanded={open}
            aria-controls={listboxId}
            aria-activedescendant={activeOptionId}
            aria-required="true"
            aria-invalid={hasError ? true : undefined}
            aria-describedby={describedBy}
            value={city}
            disabled={busy}
            placeholder="Start typing a city…"
            className={FIELD_CLASS}
            onChange={(event) => {
              onEditStarted?.();
              showSuggestionsRef.current = true;
              setCity(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                if (!open && suggestions.length) setOpen(true);
                setActiveIndex((index) => (suggestions.length ? (index + 1) % suggestions.length : -1));
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                if (!open && suggestions.length) setOpen(true);
                setActiveIndex((index) =>
                  suggestions.length ? (index <= 0 ? suggestions.length - 1 : index - 1) : -1,
                );
              } else if (event.key === "Enter" && open && activeIndex >= 0 && suggestions[activeIndex]) {
                event.preventDefault();
                pick(suggestions[activeIndex]);
              } else if (event.key === "Escape" && open) {
                event.preventDefault();
                setOpen(false);
                setActiveIndex(-1);
              }
            }}
            onBlur={() => setOpen(false)}
          />
          <ul
            id={listboxId}
            role="listbox"
            aria-label="City suggestions"
            hidden={!open}
            className="absolute left-0 right-0 top-full z-20 mt-1 max-h-60 overflow-y-auto rounded-lg border border-line bg-surface py-1 shadow-lg"
          >
            {suggestions.map((suggestion, index) => (
              <li
                key={`${suggestion.city}-${suggestion.state}`}
                id={`${listboxId}-option-${index}`}
                role="option"
                aria-selected={index === activeIndex}
                // mousedown keeps focus in the input; click alone would blur
                // first and close the list before the pick lands.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pick(suggestion)}
                className={`cursor-pointer px-3 py-2 text-sm ${index === activeIndex ? "bg-brand-soft text-action" : "text-heading hover:bg-surface-muted"}`}
              >
                {suggestion.city}, {suggestion.stateName}
              </li>
            ))}
          </ul>
        </div>
        <div className="min-w-0">
          <label htmlFor={stateId} className="mb-1 block text-xs font-semibold text-body">
            State
          </label>
          <select
            id={stateId}
            value={state}
            disabled={busy}
            required
            aria-invalid={hasError ? true : undefined}
            aria-describedby={describedBy}
            className={FIELD_CLASS}
            onChange={(event) => {
              onEditStarted?.();
              setState(event.target.value);
              setStateAuto(false);
            }}
          >
            <option value="">Choose a state</option>
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      {hint && (
        <p id={hintId} className="text-xs text-body">
          {hint}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
        <button type="submit" disabled={busy || answer === null} className={submitClassName}>
          {busy ? "Saving…" : submitLabel}
        </button>
        {skipButton}
      </div>
    </form>
  );
}
