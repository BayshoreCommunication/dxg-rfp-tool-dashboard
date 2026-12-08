"use client";

import {
  chooseOnboardingPlanAction,
  completeOnboardingAction,
  saveOrganizationDetailsAction,
  type OrganizationDetailsInput,
  type OrganizationProfile,
} from "@/app/actions/organizationProfile";
import { createBulkInvitationsAction, createInvitationAction } from "@/app/actions/invitations";
import type { OrgActionResult } from "@/app/actions/organizationApi";
import { ASSIGNABLE_ROLES, ROLE_DESCRIPTIONS, ROLE_LABELS } from "@/components/organization/members/orgAccess";
import type { InvitableRole } from "@/components/organization/members/types";
import {
  bulkInviteOutcome,
  singleInviteOutcome,
  type InviteOutcome,
} from "@/components/organization/invitations/inviteResults";
import { MAX_BULK_INVITATIONS, summarizeEmailList } from "@/components/organization/invitations/parseEmails";
import type { OnboardingStep } from "@/lib/auth/onboarding";
import { ArrowLeft, Check, CheckCircle2, Sparkles, XCircle } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { AuthError, AuthField, AuthHeading, AuthPrimaryButton, AuthSplitShell, authSecondaryButtonClass } from "./AuthShell";
import {
  COUNTRY_OPTIONS,
  DEFAULT_COUNTRY,
  initialTimeZone,
  isPlaceholderName,
  ORGANIZATION_FIELD_ERRORS,
  ORGANIZATION_TYPE_OPTIONS,
  US_TIME_ZONE_OPTIONS,
} from "./onboardingOptions";

/* Onboarding for a new organization (ORG-301): company details → plan → invite
   the team (optional) → dashboard. The backend keeps the step, so leaving and
   coming back resumes where the Owner stopped. */

type Navigate = (path: string) => void;
const replaceLocation: Navigate = (path) => window.location.replace(path);

type WizardStep = Exclude<OnboardingStep, "done">;
const STEPS: { step: WizardStep; label: string }[] = [
  { step: "details", label: "Company" },
  { step: "plan", label: "Plan" },
  { step: "team", label: "Team" },
];

// Onboarding is done by the Owner (or an Admin), who may invite every role the regular invite
// dialog offers, Team Manager included and with no team: the backend's inviteRefusal lets an
// organization admin through before any role or team check. Same list, same order.
const INVITE_ROLES: InvitableRole[] = ASSIGNABLE_ROLES;

const errorFor = (result: OrgActionResult<unknown>, fallback: string) => {
  const field = result.details?.field;
  if (result.code === "VALIDATION_ERROR" && typeof field === "string" && ORGANIZATION_FIELD_ERRORS[field]) return ORGANIZATION_FIELD_ERRORS[field];
  if (result.status === 403) return "Only the organization's Owner or an Admin can set it up.";
  if (result.status === 429) return "Too many attempts. Wait a few minutes and try again.";
  return fallback;
};

/* The wizard fits the window on a laptop or desktop screen (lg and up, and at least 520 px tall:
   the `fit:` variant): AuthSplitShell's `fit` sizes the page, the `lg:` spacing here is tighter,
   and the Company step pairs its short fields in the wide form.
   Should a step still be taller than its panel (a short window, a long list of invitation
   results), the form scrolls inside the panel and the step's buttons, which AuthSplitShell
   renders under it as `footer`, stay in view. A submit button there names its form with `form`. */
const DETAILS_FORM = "onboarding-details-form";
const INVITE_FORM = "onboarding-invite-form";

const selectClass =
  "h-11 w-full min-w-0 appearance-none rounded-lg border border-[#dfe1e3] bg-white px-3.5 text-[15px] text-navy outline-none transition-colors hover:border-gray-300 focus:border-primary focus:ring-3 focus:ring-primary/20 disabled:opacity-80";

const labelClass = "mb-2 block text-sm font-medium text-navy-light lg:mb-1.5";

const SelectField = ({
  id,
  label,
  value,
  onChange,
  disabled,
  children,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  children: ReactNode;
}) => (
  <div>
    <label htmlFor={id} className={labelClass}>
      {label}
    </label>
    <select id={id} className={selectClass} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
      {children}
    </select>
  </div>
);

const Progress = ({ current }: { current: WizardStep }) => {
  const index = STEPS.findIndex((entry) => entry.step === current);
  return (
    <ol className="mb-8 flex items-center gap-2 lg:mb-5" aria-label="Setup progress">
      {STEPS.map((entry, i) => (
        <li key={entry.step} className="flex flex-1 items-center gap-2" aria-current={i === index ? "step" : undefined}>
          <span
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] font-bold ${
              i < index ? "bg-brand-dark text-white" : i === index ? "bg-navy text-white" : "bg-white text-gray ring-1 ring-gray-border"
            }`}
          >
            {i < index ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : i + 1}
          </span>
          <span className={`text-[13px] font-medium ${i === index ? "text-navy" : "text-gray"}`}>{entry.label}</span>
          {i < STEPS.length - 1 ? <span className="h-px flex-1 bg-gray-border" /> : null}
        </li>
      ))}
    </ol>
  );
};

const BackButton = ({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className="mb-6 flex cursor-pointer items-center text-sm font-medium text-gray hover:text-navy disabled:opacity-60 lg:mb-4"
  >
    <ArrowLeft className="mr-1 h-4 w-4" />
    Back
  </button>
);

const OnboardingWizard = ({
  firstName,
  profile,
  navigate = replaceLocation,
}: {
  firstName: string;
  profile: OrganizationProfile;
  navigate?: Navigate;
}) => {
  const [step, setStep] = useState<WizardStep>(profile.onboardingStep === "done" ? "team" : profile.onboardingStep);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Counts the refusals, so the alert is brought back into view when the same message comes again.
  const [refusals, setRefusals] = useState(0);
  const fail = (message: string) => {
    setError(message);
    setRefusals((count) => count + 1);
  };

  const [details, setDetails] = useState<OrganizationDetailsInput>(() => ({
    name: isPlaceholderName(profile.name) ? "" : profile.name,
    type: profile.type ?? "",
    industry: profile.industry ?? "",
    country: DEFAULT_COUNTRY,
    timeZone: initialTimeZone(profile.timeZone),
    eventsPerYear: profile.eventsPerYear === null ? "" : String(profile.eventsPerYear),
  }));

  const [inviteText, setInviteText] = useState("");
  const [inviteRole, setInviteRole] = useState<InvitableRole>("planner");
  const [invited, setInvited] = useState<Extract<InviteOutcome, { kind: "rows" }> | null>(null);
  const inviteSummary = useMemo(() => summarizeEmailList(inviteText), [inviteText]);

  const goTo = (next: WizardStep) => {
    setError("");
    setStep(next);
  };

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch {
      fail("Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const setDetail = <K extends keyof OrganizationDetailsInput>(key: K, value: OrganizationDetailsInput[K]) => {
    setDetails((current) => ({ ...current, [key]: value }));
    if (error) setError("");
  };

  const saveDetails = (event: React.FormEvent) => {
    event.preventDefault();
    if (!details.name.trim()) {
      fail("Enter your company name.");
      return;
    }
    const events = details.eventsPerYear.trim();
    if (events && !/^\d+$/.test(events)) {
      fail(ORGANIZATION_FIELD_ERRORS.eventsPerYear);
      return;
    }
    void run(async () => {
      const result = await saveOrganizationDetailsAction({ ...details, name: details.name.trim(), eventsPerYear: events });
      if (!result.success) {
        fail(errorFor(result, "We couldn't save your company details. Try again."));
        return;
      }
      goTo("plan");
    });
  };

  const startTrial = () =>
    run(async () => {
      const result = await chooseOnboardingPlanAction("free_trial");
      if (!result.success) {
        fail(errorFor(result, "We couldn't start your trial. Try again."));
        return;
      }
      goTo("team");
    });

  const finish = () =>
    run(async () => {
      const result = await completeOnboardingAction();
      if (!result.success) {
        fail(errorFor(result, "We couldn't finish setting up. Try again."));
        return;
      }
      navigate("/dashboard");
    });

  const sendInvites = (event: React.FormEvent) => {
    event.preventDefault();
    if (inviteSummary.emails.length === 0) {
      fail("Enter at least one email address, or skip this step.");
      return;
    }
    if (inviteSummary.tooMany) {
      fail(`Invite at most ${MAX_BULK_INVITATIONS} people at a time.`);
      return;
    }
    void run(async () => {
      const [email] = inviteSummary.emails;
      const outcome =
        inviteSummary.emails.length === 1
          ? singleInviteOutcome(email, await createInvitationAction({ email, role: inviteRole, teamId: null }))
          : bulkInviteOutcome(
              await createBulkInvitationsAction({ emails: inviteSummary.emails, role: inviteRole, teamId: null }),
            );
      if (outcome.kind === "error") {
        fail(outcome.message);
        return;
      }
      setInvited(outcome);
      setInviteText("");
    });
  };

  const footer = (
    <div className="pt-6 lg:shrink-0 lg:pt-4">
      {step === "details" ? (
        <AuthPrimaryButton type="submit" form={DETAILS_FORM} disabled={busy}>
          {busy ? "Saving..." : "Continue"}
        </AuthPrimaryButton>
      ) : null}
      {step === "plan" ? (
        <>
          <AuthPrimaryButton type="button" onClick={startTrial} disabled={busy} className="mb-4">
            {busy ? "Starting..." : "Start free trial"}
          </AuthPrimaryButton>
          <p className="text-center text-[13px] text-gray">
            Need more now? Talk to us about a paid plan.
          </p>
        </>
      ) : null}
      {step === "team" ? (
        <>
          <AuthPrimaryButton type="submit" form={INVITE_FORM} disabled={busy} className="mb-4 lg:mb-3">
            {busy ? "Sending..." : "Send invitations"}
          </AuthPrimaryButton>
          <button
            type="button"
            onClick={finish}
            disabled={busy}
            className={authSecondaryButtonClass}
          >
            {invited && invited.invited > 0 ? "Go to dashboard" : "Skip for now"}
          </button>
        </>
      ) : null}
    </div>
  );

  return (
    <AuthSplitShell variant="sign-in" width="wide" fit footer={footer}>
      <Progress current={step} />

      {step === "details" ? (
        <>
          <AuthHeading
            compact
            title={firstName ? `Welcome, ${firstName}` : "Welcome"}
            subtitle="Tell us about your organization. Only the company name is required."
          />
          <AuthError compact message={error} revealKey={refusals} />
          <form id={DETAILS_FORM} onSubmit={saveDetails} noValidate>
            <div className="space-y-4 lg:space-y-3.5">
              <AuthField
                compact
                id="onboarding-name"
                label="Company name"
                autoComplete="organization"
                placeholder="Acme Events"
                maxLength={200}
                autoFocus
                value={details.name}
                disabled={busy}
                onChange={(e) => setDetail("name", e.target.value)}
              />
              <div className="grid gap-4 lg:grid-cols-2 lg:gap-3">
                <SelectField
                  id="onboarding-type"
                  label="Organization type"
                  value={details.type}
                  disabled={busy}
                  onChange={(value) => setDetail("type", value as OrganizationDetailsInput["type"])}
                >
                  <option value="">Choose one (optional)</option>
                  {ORGANIZATION_TYPE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </SelectField>
                <AuthField
                  compact
                  id="onboarding-industry"
                  label="Industry (optional)"
                  placeholder="Pharmaceuticals, technology, finance…"
                  maxLength={120}
                  value={details.industry}
                  disabled={busy}
                  onChange={(e) => setDetail("industry", e.target.value)}
                />
              </div>
              <div className="grid gap-4 lg:grid-cols-[2fr_3fr] lg:gap-3">
                <SelectField
                  id="onboarding-country"
                  label="Country"
                  value={details.country}
                  disabled={busy}
                  onChange={(value) => setDetail("country", value)}
                >
                  {COUNTRY_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </SelectField>
                <SelectField
                  id="onboarding-time-zone"
                  label="Time zone"
                  value={details.timeZone}
                  disabled={busy}
                  onChange={(value) => setDetail("timeZone", value)}
                >
                  {US_TIME_ZONE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </SelectField>
              </div>
              <AuthField
                compact
                id="onboarding-events"
                label="Events per year (optional)"
                inputMode="numeric"
                placeholder="12"
                value={details.eventsPerYear}
                disabled={busy}
                // Kept as typed: stripping non-digits turned "-5" into "5" without a word. Continue
                // checks it and says what's wrong.
                onChange={(e) => setDetail("eventsPerYear", e.target.value)}
              />
            </div>
          </form>
        </>
      ) : null}

      {step === "plan" ? (
        <>
          <BackButton onClick={() => goTo("details")} disabled={busy} />
          <AuthHeading compact title="Choose your plan" subtitle="Start free. You can upgrade when paid plans open." />
          <AuthError compact message={error} revealKey={refusals} />
          <div className="rounded-lg border-2 border-brand bg-white p-5">
            <div className="mb-2 flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-brand" />
              <p className="text-base font-semibold text-navy">Free trial</p>
            </div>
            <ul className="space-y-1.5 text-sm text-gray">
              <li>Create up to 2 proposals with your team.</li>
              <li>Vendor responses and proposal intelligence unlock on a paid plan.</li>
            </ul>
          </div>
        </>
      ) : null}

      {step === "team" ? (
        <>
          <BackButton onClick={() => goTo("plan")} disabled={busy} />
          <AuthHeading compact title="Invite your team" subtitle="Add the people you plan events with. You can do this later too." />
          <AuthError compact message={error} revealKey={refusals} />
          {invited ? (
            <div role="status" className="mb-6 rounded-lg border border-gray-border bg-white p-4 lg:mb-4 lg:p-3">
              <p className="mb-2 text-sm font-semibold text-navy">
                {invited.invited === 1 ? "1 invitation sent" : `${invited.invited} invitations sent`}
              </p>
              <ul className="space-y-1 text-[13px]">
                {invited.rows.map((row) => (
                  <li key={row.row} className="flex items-start gap-2">
                    {row.invited ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />
                    ) : (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
                    )}
                    <span className="break-all text-gray-700">
                      {row.email}
                      {row.reason ? <span className="text-gray-500"> — {row.reason}</span> : null}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <form id={INVITE_FORM} onSubmit={sendInvites} noValidate>
            <div className="mb-4">
              <label htmlFor="onboarding-invite-emails" className={labelClass}>
                Email addresses
              </label>
              <textarea
                id="onboarding-invite-emails"
                rows={3}
                placeholder="sam@company.com, alex@company.com"
                className="w-full rounded-lg border border-[#dfe1e3] bg-white px-3.5 py-2.5 text-[15px] text-navy outline-none transition-colors placeholder:text-gray-muted hover:border-gray-300 focus:border-primary focus:ring-3 focus:ring-primary/20"
                value={inviteText}
                disabled={busy}
                onChange={(e) => {
                  setInviteText(e.target.value);
                  if (error) setError("");
                }}
              />
              {inviteSummary.invalid.length > 0 ? (
                <p className="mt-1 text-[12px] font-medium text-amber-600">
                  Check {inviteSummary.invalid.length === 1 ? "this address" : "these addresses"}:{" "}
                  {inviteSummary.invalid.join(", ")}
                </p>
              ) : null}
            </div>
            <div>
              <SelectField
                id="onboarding-invite-role"
                label="Role"
                value={inviteRole}
                disabled={busy}
                onChange={(value) => setInviteRole(value as InvitableRole)}
              >
                {INVITE_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {ROLE_LABELS[role]} — {ROLE_DESCRIPTIONS[role]}
                  </option>
                ))}
              </SelectField>
            </div>
          </form>
        </>
      ) : null}
    </AuthSplitShell>
  );
};

export default OnboardingWizard;
