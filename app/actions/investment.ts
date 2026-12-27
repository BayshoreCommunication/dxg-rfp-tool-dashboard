"use server";

import { planRefusalMessage } from "@/lib/billing/limits";
import { BACKEND_URL } from "@/lib/config";
import { authenticatedBackendFetch } from "@/lib/server/backendClient";

type Result<T> =
  | { success: true; data: T }
  | { success: false; code: string; message: string };

const safeMessages: Record<string, string> = {
  INVESTMENT_GUIDANCE_DISABLED:
    "Investment guidance is not enabled for this environment yet.",
  INVESTMENT_GUIDANCE_NOT_FOUND:
    "No investment guidance has been generated for this proposal yet.",
  PROPOSAL_NOT_FOUND: "This proposal could not be found.",
  AUTHORIZATION_DENIED: "You do not have permission to perform this action.",
};

/** One multiplier the engine applied to a line (regional, union, in-house, …). */
export type InvestmentAppliedFactor = {
  kind: string;
  label: string;
  factor: number;
};
export type InvestmentLineItem = {
  category: string;
  label: string;
  currency: string;
  lowMinor: number;
  midMinor: number;
  highMinor: number;
  /** Engine v2 fields. Legacy reports predate them, so they degrade to null / [] / false. */
  templateKey: string;
  componentKey: string;
  kind: "equipment" | "labor" | null;
  quantity: number | null;
  unitLabel: string | null;
  implied: boolean;
  appliedFactors: InvestmentAppliedFactor[];
  provenance: {
    pricingRecordIds: string[];
    ruleIds: string[];
    drivers: Record<string, number>;
  };
};
export type InvestmentRefusal = { category: string; reason: string; ask: string };
export type InvestmentAncillary = {
  factor: string;
  status: "estimated" | "venue_dependent" | "no_data";
  note: string;
  lowMinor?: number;
  midMinor?: number;
  highMinor?: number;
};
export type InvestmentRecommendation = {
  ruleKey: string;
  title: string;
  guidanceText: string;
  explanation: string;
};
export type InvestmentConfidenceBand = "high" | "medium" | "low";
export type InvestmentConfidenceDeduction = {
  ruleKey: string;
  label: string;
  deduction: number;
  reason: string;
};
export type InvestmentConfidence = {
  score: number;
  band: InvestmentConfidenceBand;
  deductions: InvestmentConfidenceDeduction[];
  note: string;
};
export type InvestmentAssumption = { key: string; label: string; note: string };
export type InvestmentScenario = {
  key: string;
  label: string;
  lowMinor: number;
  midMinor: number;
  highMinor: number;
  basis: string;
};
export type InvestmentBasis = {
  market: string | null;
  regionalFactor: number;
  unionKey: string;
  unionFactor: number;
  inHouseKey: string;
  inHouseFactor: number;
  serviceChargeFactor: number;
  multiDayFactor: number;
  days: number;
  showDayEquipmentBasis: string;
};
export type InvestmentMoneyRange = {
  currency: string;
  lowMinor: number;
  midMinor: number;
  highMinor: number;
};
export type InvestmentBudgetAnalysis = {
  calculationVersion: string;
  pricingReleaseVersion: string;
  ruleReleaseVersion: string;
  status: "exact_approved_value" | "estimate_range" | "incomplete";
  currency: string | null;
  included: Array<{ key: string; label: string; source: string }>;
  missing: Array<{ key: string; label: string; reason: string }>;
  needsConfirmation: Array<{ key: string; label: string; reason: string }>;
  optional: Array<{ key: string; label: string; reason: string }>;
  possibleSavings: Array<{
    key: string;
    label: string;
    reason: string;
    estimatedImpact: InvestmentMoneyRange | null;
  }>;
  categoryBreakdown: Array<{
    category: string;
    amount: InvestmentMoneyRange;
  }>;
  roomBreakdown: Array<{
    roomKey: string;
    roomLabel: string;
    status: "allocated_range" | "not_allocated";
    amount: InvestmentMoneyRange | null;
    allocationBasis: string;
  }>;
  laborSubtotal: InvestmentMoneyRange | null;
  equipmentSubtotal: InvestmentMoneyRange | null;
  sharedServicesSubtotal: InvestmentMoneyRange | null;
  estimatedAncillarySubtotal: InvestmentMoneyRange | null;
  calculatedTotal: InvestmentMoneyRange | null;
  completeTotal: InvestmentMoneyRange | null;
  budgetCeiling: {
    amountMinor: number;
    currency: string;
    source: "explicit_amount" | "planning_band";
    label: string;
  } | null;
  warnings: Array<{
    code: string;
    severity: "blocking" | "warning" | "info";
    explanation: string;
    suggestedNextAction: string;
    paths: string[];
    estimatedImpact: InvestmentMoneyRange | null;
  }>;
};
export type InvestmentReport = {
  id: string;
  proposalVersion: number;
  engineVersion: string;
  currency: string | null;
  totalLowMinor: number | null;
  totalMidMinor: number | null;
  totalHighMinor: number | null;
  lineItems: InvestmentLineItem[];
  refusals: InvestmentRefusal[];
  ancillary: InvestmentAncillary[];
  recommendations: InvestmentRecommendation[];
  /** Engine v2 reasoning. Legacy reports carry none of it, hence null / []. */
  confidence: InvestmentConfidence | null;
  assumptions: InvestmentAssumption[];
  scenarios: InvestmentScenario[];
  basis: InvestmentBasis | null;
  calculationVersion: string;
  pricingReleaseVersion: string;
  ruleReleaseVersion: string;
  budgetAnalysis: InvestmentBudgetAnalysis | null;
  createdAt: string;
  /** Whether this environment serves the download. Absent (older API) means off. */
  exportEnabled: boolean;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;
const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
const asMinor = (value: unknown): number | null => {
  // Number(null) is 0, which would turn "no total" into "$0". Treat blanks as absent.
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};
/** A multiplier we are willing to print. Non-numeric or absurd values collapse to the neutral 1. */
const asFactor = (value: unknown): number => {
  const n = asMinor(value);
  return n !== null && n > 0 && n < 1000 ? n : 1;
};
const text = (value: unknown): string => (typeof value === "string" ? value : "");
const rows = <T,>(value: unknown, parse: (item: Record<string, unknown>) => T | null): T[] =>
  (Array.isArray(value) ? value : []).flatMap((item) => {
    if (!isRecord(item)) return [];
    const parsed = parse(item);
    return parsed === null ? [] : [parsed];
  });

const BANDS: InvestmentConfidenceBand[] = ["high", "medium", "low"];
const bandFor = (value: unknown, score: number): InvestmentConfidenceBand => {
  const band = BANDS.find((candidate) => candidate === value);
  // An unrecognised band is re-derived from the score rather than dropped.
  return band ?? (score >= 85 ? "high" : score >= 65 ? "medium" : "low");
};

const parseConfidence = (value: unknown): InvestmentConfidence | null => {
  if (!isRecord(value)) return null;
  const raw = asMinor(value.score);
  if (raw === null) return null;
  const score = Math.round(Math.min(100, Math.max(0, raw)));
  return {
    score,
    band: bandFor(value.band, score),
    deductions: rows(value.deductions, (item) => {
      const deduction = asMinor(item.deduction);
      if (typeof item.label !== "string" || deduction === null) return null;
      return {
        ruleKey: String(item.ruleKey ?? ""),
        label: item.label,
        deduction: Math.max(0, Math.round(deduction)),
        reason: text(item.reason),
      };
    }),
    note: text(value.note),
  };
};

const parseBasis = (value: unknown): InvestmentBasis | null => {
  if (!isRecord(value)) return null;
  const days = asMinor(value.days);
  return {
    market: typeof value.market === "string" && value.market ? value.market : null,
    regionalFactor: asFactor(value.regionalFactor),
    unionKey: text(value.unionKey),
    unionFactor: asFactor(value.unionFactor),
    inHouseKey: text(value.inHouseKey),
    inHouseFactor: asFactor(value.inHouseFactor),
    serviceChargeFactor: asFactor(value.serviceChargeFactor),
    multiDayFactor: asFactor(value.multiDayFactor),
    days: days !== null && days > 0 ? Math.round(days) : 1,
    showDayEquipmentBasis: text(value.showDayEquipmentBasis),
  };
};

const parseMoneyRange = (value: unknown): InvestmentMoneyRange | null => {
  if (!isRecord(value) || typeof value.currency !== "string") return null;
  const lowMinor = asMinor(value.lowMinor);
  const midMinor = asMinor(value.midMinor);
  const highMinor = asMinor(value.highMinor);
  return lowMinor !== null && midMinor !== null && highMinor !== null
    ? { currency: value.currency, lowMinor, midMinor, highMinor }
    : null;
};

const parseBudgetAnalysis = (
  value: unknown,
): InvestmentBudgetAnalysis | null => {
  if (!isRecord(value) || typeof value.calculationVersion !== "string")
    return null;
  const status = [
    "exact_approved_value",
    "estimate_range",
    "incomplete",
  ].includes(String(value.status))
    ? (value.status as InvestmentBudgetAnalysis["status"])
    : "incomplete";
  const labeled = (
    source: unknown,
    reasonKey: "source" | "reason",
  ): Array<{ key: string; label: string; source?: string; reason?: string }> =>
    rows(source, (item) =>
      typeof item.label === "string"
        ? {
            key: String(item.key ?? ""),
            label: item.label,
            [reasonKey]: text(item[reasonKey]),
          }
        : null,
    );
  const budgetCeiling = isRecord(value.budgetCeiling)
    ? {
        amountMinor: asMinor(value.budgetCeiling.amountMinor) ?? 0,
        currency: text(value.budgetCeiling.currency),
        source:
          value.budgetCeiling.source === "explicit_amount"
            ? ("explicit_amount" as const)
            : ("planning_band" as const),
        label: text(value.budgetCeiling.label),
      }
    : null;
  return {
    calculationVersion: value.calculationVersion,
    pricingReleaseVersion: text(value.pricingReleaseVersion),
    ruleReleaseVersion: text(value.ruleReleaseVersion),
    status,
    currency: typeof value.currency === "string" ? value.currency : null,
    included: labeled(value.included, "source").map((item) => ({
      key: item.key,
      label: item.label,
      source: item.source ?? "",
    })),
    missing: labeled(value.missing, "reason").map((item) => ({
      key: item.key,
      label: item.label,
      reason: item.reason ?? "",
    })),
    needsConfirmation: labeled(value.needsConfirmation, "reason").map(
      (item) => ({
        key: item.key,
        label: item.label,
        reason: item.reason ?? "",
      }),
    ),
    optional: labeled(value.optional, "reason").map((item) => ({
      key: item.key,
      label: item.label,
      reason: item.reason ?? "",
    })),
    possibleSavings: rows(value.possibleSavings, (item) =>
      typeof item.label === "string"
        ? {
            key: String(item.key ?? ""),
            label: item.label,
            reason: text(item.reason),
            estimatedImpact: parseMoneyRange(item.estimatedImpact),
          }
        : null,
    ),
    categoryBreakdown: rows(value.categoryBreakdown, (item) => {
      const amount = parseMoneyRange(item.amount);
      return typeof item.category === "string" && amount
        ? { category: item.category, amount }
        : null;
    }),
    roomBreakdown: rows(value.roomBreakdown, (item) => ({
      roomKey: String(item.roomKey ?? ""),
      roomLabel: String(item.roomLabel || "Room"),
      status:
        item.status === "allocated_range"
          ? ("allocated_range" as const)
          : ("not_allocated" as const),
      amount: parseMoneyRange(item.amount),
      allocationBasis: text(item.allocationBasis),
    })),
    laborSubtotal: parseMoneyRange(value.laborSubtotal),
    equipmentSubtotal: parseMoneyRange(value.equipmentSubtotal),
    sharedServicesSubtotal: parseMoneyRange(value.sharedServicesSubtotal),
    estimatedAncillarySubtotal: parseMoneyRange(
      value.estimatedAncillarySubtotal,
    ),
    calculatedTotal: parseMoneyRange(value.calculatedTotal),
    completeTotal: parseMoneyRange(value.completeTotal),
    budgetCeiling,
    warnings: rows(value.warnings, (item) =>
      typeof item.explanation === "string"
        ? {
            code: String(item.code ?? ""),
            severity: ["blocking", "warning", "info"].includes(
              String(item.severity),
            )
              ? (item.severity as "blocking" | "warning" | "info")
              : ("info" as const),
            explanation: item.explanation,
            suggestedNextAction: text(item.suggestedNextAction),
            paths: strings(item.paths),
            estimatedImpact: parseMoneyRange(item.estimatedImpact),
          }
        : null,
    ),
  };
};

const normalize = (raw: unknown): InvestmentReport | null => {
  if (!isRecord(raw)) return null;
  return {
    id: String(raw.id ?? ""),
    proposalVersion: asMinor(raw.proposalVersion) ?? 0,
    engineVersion: String(raw.engineVersion ?? ""),
    currency: typeof raw.currency === "string" && raw.currency ? raw.currency : null,
    totalLowMinor: asMinor(raw.totalLowMinor),
    totalMidMinor: asMinor(raw.totalMidMinor),
    totalHighMinor: asMinor(raw.totalHighMinor),
    lineItems: rows(raw.lineItems, (item) => {
      if (typeof item.label !== "string") return null;
      const provenance = isRecord(item.provenance) ? item.provenance : {};
      const drivers = isRecord(provenance.drivers) ? provenance.drivers : {};
      const quantity = asMinor(item.quantity);
      return {
        category: String(item.category ?? ""),
        label: item.label,
        currency: String(item.currency ?? ""),
        lowMinor: asMinor(item.lowMinor) ?? 0,
        midMinor: asMinor(item.midMinor) ?? 0,
        highMinor: asMinor(item.highMinor) ?? 0,
        templateKey: text(item.templateKey),
        componentKey: text(item.componentKey),
        kind: item.kind === "equipment" || item.kind === "labor" ? item.kind : null,
        quantity: quantity !== null && quantity > 0 ? quantity : null,
        unitLabel: typeof item.unitLabel === "string" && item.unitLabel ? item.unitLabel : null,
        implied: item.implied === true,
        appliedFactors: rows(item.appliedFactors, (factor) =>
          typeof factor.label === "string" && asMinor(factor.factor) !== null
            ? { kind: text(factor.kind), label: factor.label, factor: asFactor(factor.factor) }
            : null,
        ),
        provenance: {
          pricingRecordIds: strings(provenance.pricingRecordIds),
          ruleIds: strings(provenance.ruleIds),
          drivers: Object.fromEntries(
            Object.entries(drivers).flatMap(([name, quantity]) =>
              Number.isFinite(Number(quantity)) ? [[name, Number(quantity)]] : [],
            ),
          ),
        },
      };
    }),
    refusals: rows(raw.refusals, (item) =>
      typeof item.reason === "string" && typeof item.ask === "string"
        ? { category: String(item.category ?? ""), reason: item.reason, ask: item.ask }
        : null,
    ),
    ancillary: rows(raw.ancillary, (item) => {
      if (typeof item.factor !== "string") return null;
      const status = item.status === "estimated" || item.status === "venue_dependent" || item.status === "no_data"
        ? item.status
        : "no_data";
      const low = asMinor(item.lowMinor), mid = asMinor(item.midMinor), high = asMinor(item.highMinor);
      return {
        factor: item.factor,
        status,
        note: String(item.note ?? ""),
        ...(low !== null ? { lowMinor: low } : {}),
        ...(mid !== null ? { midMinor: mid } : {}),
        ...(high !== null ? { highMinor: high } : {}),
      };
    }),
    recommendations: rows(raw.recommendations, (item) =>
      typeof item.title === "string" && typeof item.guidanceText === "string"
        ? {
            ruleKey: String(item.ruleKey ?? ""),
            title: item.title,
            guidanceText: item.guidanceText,
            explanation: String(item.explanation ?? ""),
          }
        : null,
    ),
    confidence: parseConfidence(raw.confidence),
    assumptions: rows(raw.assumptions, (item) =>
      typeof item.label === "string"
        ? { key: String(item.key ?? ""), label: item.label, note: text(item.note) }
        : null,
    ),
    scenarios: rows(raw.scenarios, (item) => {
      const mid = asMinor(item.midMinor);
      if (typeof item.label !== "string" || mid === null) return null;
      return {
        key: String(item.key ?? item.label),
        label: item.label,
        lowMinor: asMinor(item.lowMinor) ?? mid,
        midMinor: mid,
        highMinor: asMinor(item.highMinor) ?? mid,
        basis: text(item.basis),
      };
    }),
    basis: parseBasis(raw.basis),
    calculationVersion: text(raw.calculationVersion),
    pricingReleaseVersion: text(raw.pricingReleaseVersion),
    ruleReleaseVersion: text(raw.ruleReleaseVersion),
    budgetAnalysis: parseBudgetAnalysis(raw.budgetAnalysis),
    createdAt: String(raw.createdAt ?? ""),
    exportEnabled: raw.exportEnabled === true,
  };
};

const call = async (
  proposalId: string,
  init?: RequestInit,
): Promise<Result<InvestmentReport>> => {
  const suffix = init?.method === "POST" ? "" : "/latest";
  try {
    const response = await authenticatedBackendFetch(
      `${BACKEND_URL}/api/v1/proposals/${encodeURIComponent(proposalId)}/investment-guidance-reports${suffix}`,
      {
        ...init,
        cache: "no-store",
        headers: {
          "X-Correlation-ID": crypto.randomUUID(),
          ...(init?.headers ?? {}),
        },
      },
    );
    const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) {
      const code = String(body.code || `HTTP_${response.status}`);
      return {
        success: false,
        code,
        message:
          planRefusalMessage(body) ??
          safeMessages[code] ??
          String(body.title || "Investment guidance could not be completed."),
      };
    }
    const report = normalize(body.data);
    return report
      ? { success: true, data: report }
      : { success: false, code: "INVALID_RESPONSE", message: "The service returned an unexpected response." };
  } catch {
    return {
      success: false,
      code: "NETWORK_ERROR",
      message: "The investment guidance service could not be reached.",
    };
  }
};

export const generateInvestmentGuidanceAction = async (proposalId: string) =>
  await call(proposalId, { method: "POST" });
export const getLatestInvestmentGuidanceAction = async (proposalId: string) =>
  await call(proposalId);
