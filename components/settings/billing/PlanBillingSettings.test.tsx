import { render, screen } from "@testing-library/react";
import type { Entitlements } from "@/lib/entitlements/entitlements";
import PlanBillingSettings from "./PlanBillingSettings";

type Overrides = Partial<Omit<Entitlements, "rfps">> & { rfps?: Partial<Entitlements["rfps"]> };
const plan = (overrides: Overrides = {}): Entitlements => ({
  plan: "free_trial",
  exempt: false,
  features: { vendorResponses: false, proposalIntelligence: false },
  ...overrides,
  rfps: { created: 1, limit: 2, remaining: 1, canCreate: true, ...overrides.rfps },
});

describe("PlanBillingSettings", () => {
  test("shows the free trial's proposals used, locked features and the upgrade route for an Owner", () => {
    render(<PlanBillingSettings entitlements={plan()} canUpgrade />);
    expect(screen.getByText("Free trial")).toBeInTheDocument();
    expect(screen.getByText("1 of 2 proposals used")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Proposals used" })).toHaveAttribute("aria-valuenow", "1");
    expect(screen.getByText(/Vendor responses/)).toHaveTextContent("not included");
    expect(screen.getByRole("link", { name: "Contact us to upgrade" })).toHaveAttribute("href", "/support");
  });

  test("tells other roles who can change the plan instead of offering the upgrade", () => {
    render(<PlanBillingSettings entitlements={plan()} canUpgrade={false} />);
    expect(screen.queryByRole("link", { name: "Contact us to upgrade" })).not.toBeInTheDocument();
    expect(screen.getByText("Owners and Admins can ask to change the plan.")).toBeInTheDocument();
  });

  test("shows full access as unlimited with every feature included", () => {
    render(
      <PlanBillingSettings
        entitlements={plan({
          plan: "full_access",
          features: { vendorResponses: true, proposalIntelligence: true },
          rfps: { created: 7, limit: null, remaining: null },
        })}
        canUpgrade
      />,
    );
    expect(screen.getByText("Unlimited")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Contact us to upgrade" })).not.toBeInTheDocument();
    expect(screen.getByText(/Proposal intelligence/)).toHaveTextContent("included");
  });

  test("says so when the plan can't be read", () => {
    render(<PlanBillingSettings entitlements={null} canUpgrade />);
    expect(screen.getByText(/couldn't be loaded/)).toBeInTheDocument();
  });
});
