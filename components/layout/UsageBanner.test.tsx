import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { makeQueryClient } from "@/components/providers/QueryProvider";
import { billingSummaryFixture } from "@/lib/billing/fixtures";
import type { BillingSummary } from "@/lib/billing/billing";
import UsageBanner, { DISMISSED_KEY } from "./UsageBanner";

const mockSummary = jest.fn();
let mockPath = "/dashboard";
jest.mock("@/app/actions/billing", () => ({ getBillingSummaryAction: () => mockSummary() }));
jest.mock("next/navigation", () => ({ usePathname: () => mockPath }));

const answer = (summary: BillingSummary | null) => mockSummary.mockResolvedValue({ ok: true, data: summary });
const usage = (proposals: number, credits: number, enforced = true) => ({
  proposals: { used: proposals, limit: 10, enforced },
  aiCredits: { used: credits, limit: 500, enforced },
  seats: { used: 1, limit: 5, enforced },
  teams: { used: 0, limit: null },
});
const renderBanner = () => render(<QueryClientProvider client={makeQueryClient()}><UsageBanner /></QueryClientProvider>);

beforeEach(() => {
  mockSummary.mockReset();
  mockPath = "/dashboard";
  window.localStorage.clear();
});

describe("UsageBanner", () => {
  test("nothing below 80%", async () => {
    answer(billingSummaryFixture({ usage: usage(1, 10) }));
    renderBanner();
    await waitFor(() => expect(mockSummary).toHaveBeenCalled());
    expect(screen.queryByTestId("usage-banner")).not.toBeInTheDocument();
  });

  test("nothing when the summary can't be read, or the server has none", async () => {
    mockSummary.mockResolvedValue({ ok: false, error: "Your plan couldn't be loaded." });
    const first = renderBanner();
    await waitFor(() => expect(mockSummary).toHaveBeenCalled());
    expect(screen.queryByTestId("usage-banner")).not.toBeInTheDocument();
    first.unmount();
    answer(null);
    renderBanner();
    await waitFor(() => expect(mockSummary).toHaveBeenCalledTimes(2));
    expect(screen.queryByTestId("usage-banner")).not.toBeInTheDocument();
  });

  test("an enforced full meter says AI is paused, links to the plans, and can't be dismissed", async () => {
    answer(billingSummaryFixture({ usage: usage(1, 500) }));
    renderBanner();
    const alert = await screen.findByRole("status");
    expect(alert).toHaveTextContent("AI features are paused");
    expect(screen.getByRole("link", { name: "Choose a plan" })).toHaveAttribute("href", "/settings/billing");
    expect(screen.queryByRole("button", { name: "Dismiss this notice" })).not.toBeInTheDocument();
  });

  test("an 80% notice can be dismissed, and stays dismissed", async () => {
    answer(billingSummaryFixture({ usage: usage(8, 10) }));
    const first = renderBanner();
    expect(await screen.findByRole("status")).toHaveTextContent("used 8 of the 10 proposals");
    fireEvent.click(screen.getByRole("button", { name: "Dismiss this notice" }));
    expect(screen.queryByTestId("usage-banner")).not.toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem(DISMISSED_KEY) ?? "[]")).toEqual(["proposals:2026-12:10:80"]);
    first.unmount();
    renderBanner();
    await waitFor(() => expect(mockSummary).toHaveBeenCalledTimes(2));
    await act(async () => {});
    expect(screen.queryByTestId("usage-banner")).not.toBeInTheDocument();
  });

  test("a member who isn't the Owner is told to ask the Owner", async () => {
    answer(billingSummaryFixture({ canManage: false, usage: usage(10, 0) }));
    renderBanner();
    expect(await screen.findByRole("status")).toHaveTextContent("Ask your organization's Owner to upgrade.");
    expect(screen.getByRole("link", { name: "See plans" })).toBeInTheDocument();
  });

  test("a full meter whose check is report only promises no stop", async () => {
    answer(billingSummaryFixture({ usage: usage(1, 500, false) }));
    renderBanner();
    const notice = await screen.findByRole("status");
    expect(notice).toHaveTextContent("Upgrade for a larger allowance.");
    expect(notice).not.toHaveTextContent("paused");
  });

  test("not on Plan & billing, which shows the same facts", async () => {
    mockPath = "/settings/billing";
    answer(billingSummaryFixture({ usage: usage(10, 500) }));
    renderBanner();
    await waitFor(() => expect(mockSummary).toHaveBeenCalled());
    expect(screen.queryByTestId("usage-banner")).not.toBeInTheDocument();
  });
});
