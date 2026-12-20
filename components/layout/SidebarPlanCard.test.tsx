import { render, screen, within } from "@testing-library/react";
import type { Entitlements } from "@/lib/entitlements/entitlements";
import SidebarPlanCard from "./SidebarPlanCard";

type PlanOverrides = Partial<Omit<Entitlements, "rfps">> & { rfps?: Partial<Entitlements["rfps"]> };

const plan = (overrides: PlanOverrides = {}): Entitlements => ({
  plan: "free_trial",
  exempt: false,
  features: { vendorResponses: false, proposalIntelligence: false },
  ...overrides,
  rfps: { created: 1, limit: 2, remaining: 1, canCreate: true, ...overrides.rfps },
});

describe("SidebarPlanCard", () => {
  test("counts proposals against the limit with a progress bar", () => {
    render(<SidebarPlanCard entitlements={plan()} canUpgrade collapsed={false} />);
    const card = screen.getByRole("region", { name: "Your plan" });
    expect(card).toHaveTextContent("Free trial");
    expect(card).toHaveTextContent("1 of 2 proposals used");
    const bar = within(card).getByRole("progressbar", { name: "Proposals used" });
    expect(bar).toHaveAttribute("aria-valuenow", "1");
    expect(bar).toHaveAttribute("aria-valuemax", "2");
    expect(within(card).getByRole("link", { name: "Upgrade" })).toHaveAttribute("href", "/settings/billing");
  });

  test("hides Upgrade from members who can't change the plan", () => {
    render(<SidebarPlanCard entitlements={plan()} canUpgrade={false} collapsed={false} />);
    expect(screen.queryByRole("link", { name: "Upgrade" })).not.toBeInTheDocument();
  });

  test("shows an unlimited plan without a bar or Upgrade", () => {
    render(
      <SidebarPlanCard
        entitlements={plan({ plan: "full_access", rfps: { created: 9, limit: null, remaining: null } })}
        canUpgrade
        collapsed={false}
      />,
    );
    const card = screen.getByRole("region", { name: "Your plan" });
    expect(card).toHaveTextContent("Full access");
    expect(card).toHaveTextContent("Unlimited proposals");
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Upgrade" })).not.toBeInTheDocument();
  });

  test("shows nothing for an unknown plan or a legacy organization", () => {
    const { container, rerender } = render(<SidebarPlanCard entitlements={null} canUpgrade collapsed={false} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<SidebarPlanCard entitlements={plan({ exempt: true })} canUpgrade collapsed={false} />);
    expect(container).toBeEmptyDOMElement();
  });

  test("collapses to a used/limit tile with the full summary for assistive tech", () => {
    render(<SidebarPlanCard entitlements={plan({ rfps: { created: 2, canCreate: false } })} canUpgrade collapsed />);
    const tile = screen.getByRole("note", { name: "Free trial: 2 of 2 proposals used" });
    expect(tile).toHaveTextContent("2/2");
  });
});
