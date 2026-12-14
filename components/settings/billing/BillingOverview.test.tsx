import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { billingSummaryFixture } from "@/lib/billing/fixtures";
import BillingOverview from "./BillingOverview";

jest.mock("@/app/actions/billing", () => ({
  startCheckoutAction: jest.fn(),
  openBillingPortalAction: jest.fn(),
}));
jest.mock("@/lib/billing/navigate", () => ({ leaveForStripe: jest.fn() }));
const replace = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ replace }), usePathname: () => "/settings/billing" }));
import { openBillingPortalAction, startCheckoutAction } from "@/app/actions/billing";
import { leaveForStripe } from "@/lib/billing/navigate";

describe("BillingOverview", () => {
  beforeEach(() => {
    jest.mocked(startCheckoutAction).mockReset();
    jest.mocked(openBillingPortalAction).mockReset();
  });

  test("shows the plan, its renewal, the meters near and at their limit, and Manage billing for the Owner", () => {
    render(<BillingOverview summary={billingSummaryFixture()} />);
    expect(screen.getByText("Renews on 14 January 2027, billed monthly.")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Proposals used" })).toHaveAttribute("aria-valuetext", "8 of 10 proposals used");
    expect(screen.getByRole("progressbar", { name: "Members used" })).toHaveAttribute("aria-valuetext", "5 of 5 members used, limit reached");
    expect(screen.getByText("1 used, unlimited")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Manage billing" })).toBeInTheDocument();
    // Subscribed: another plan is switched in the portal, never a second checkout.
    expect(screen.getByRole("button", { name: "Switch in Manage billing to Pro" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Choose/ })).not.toBeInTheDocument();
  });

  test("an Owner with no subscription chooses a plan and interval, and goes to Stripe Checkout", async () => {
    jest.mocked(startCheckoutAction).mockResolvedValue({ ok: true, data: "https://checkout.stripe.com/c/pay/cs_test_1" });
    render(<BillingOverview summary={billingSummaryFixture({ subscription: null, status: "none", hasBillingAccount: false, plans: billingSummaryFixture().plans.map((plan) => ({ ...plan, current: false })) })} />);
    expect(screen.queryByRole("button", { name: "Manage billing" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Yearly" }));
    expect(screen.getByRole("button", { name: "Yearly" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Not offered yearly.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Choose Starter" }));
    expect(startCheckoutAction).toHaveBeenCalledWith({ planKey: "starter", interval: "year" });
    expect(leaveForStripe).toHaveBeenCalledWith("https://checkout.stripe.com/c/pay/cs_test_1");
  });

  test("a refusal is shown in fixed words; a plan not yet sold online leads to support", async () => {
    jest.mocked(startCheckoutAction).mockResolvedValue({ ok: false, error: "That plan can't be bought online yet. Contact us to change plans." });
    const summary = billingSummaryFixture({ subscription: null, status: "none" });
    summary.plans[1].prices.month!.buyable = false;
    summary.plans[0].current = false;
    render(<BillingOverview summary={summary} />);
    expect(screen.getByRole("link", { name: /Contact us about Pro/ })).toHaveAttribute("href", "/support");
    await userEvent.click(screen.getByRole("button", { name: "Choose Starter" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("can't be bought online yet");
  });

  test("a call that never answers leaves a message, not a stuck button", async () => {
    jest.mocked(openBillingPortalAction).mockRejectedValue(new Error("network"));
    render(<BillingOverview summary={billingSummaryFixture()} />);
    await userEvent.click(screen.getByRole("button", { name: "Manage billing" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Try again.");
    expect(screen.getByRole("button", { name: "Manage billing" })).toBeEnabled();
  });

  test("an Owner whose billing can't be changed online is sent to support", () => {
    render(<BillingOverview summary={billingSummaryFixture({ billingAvailable: false })} />);
    expect(screen.queryByRole("button", { name: "Manage billing" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Contact us about Pro/ })).toHaveAttribute("href", "/support");
  });

  test("other members see the plan and usage but no billing controls, and aren't thanked for a payment", () => {
    render(<BillingOverview checkout="success" summary={billingSummaryFixture({ canManage: false })} />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByText("Only the organization's Owner can change the plan or billing.")).toBeInTheDocument();
    expect(screen.queryAllByRole("button").map((button) => button.textContent)).toEqual(["Monthly", "Yearly"]);
    const plansSection = screen.getByRole("region", { name: "Plans" });
    expect(within(plansSection).getByText("Pro")).toBeInTheDocument();
  });

  test("a failed payment says by when; the return from checkout is acknowledged", () => {
    render(<BillingOverview checkout="success" summary={billingSummaryFixture({ status: "past_due", subscription: { status: "past_due", interval: "month", renewsAt: null, cancelsAtPeriodEnd: false, graceEndsAt: "2026-12-21T00:00:00.000Z" } })} />);
    expect(screen.getByRole("status")).toHaveTextContent("Your payment went through");
    expect(replace).toHaveBeenCalledWith("/settings/billing", { scroll: false });
    expect(screen.getByText(/Update your card by 21 December 2026/)).toBeInTheDocument();
  });
});
