import { render, screen } from "@testing-library/react";
import type { Entitlements } from "@/lib/entitlements/entitlements";
import { teamFigures, TeamSummaryView } from "./TeamSummary";

jest.mock("@/app/actions/entitlements", () => ({ getEntitlementsAction: jest.fn() }));
jest.mock("@/app/actions/invitations", () => ({ listInvitationsAction: jest.fn() }));
jest.mock("@/app/actions/organizationMembers", () => ({ listMembersAction: jest.fn(), getOrganizationAccessAction: jest.fn() }));

const TeamSummary = (props: Parameters<typeof teamFigures>[0]) => <TeamSummaryView figures={teamFigures(props)} />;

const freeTrial: Entitlements = {
  plan: "free_trial",
  exempt: false,
  rfps: { created: 1, limit: 2, remaining: 1, canCreate: true },
  features: { vendorResponses: false, proposalIntelligence: false },
};

describe("TeamSummary", () => {
  test("shows members, pending invitations and the plan with proposals used", () => {
    render(<TeamSummary activeMembers={4} pendingInvites={1} entitlements={freeTrial} />);
    const summary = screen.getByRole("region", { name: "Team summary" });
    expect(summary).toHaveTextContent("Active members4");
    expect(summary).toHaveTextContent("Pending invitations1");
    expect(summary).toHaveTextContent("PlanFree trial");
    expect(screen.getByRole("link", { name: "1 of 2 proposals used" })).toHaveAttribute("href", "/settings/billing");
  });

  test("leaves out the figures a role can't read", () => {
    render(<TeamSummary activeMembers={null} pendingInvites={null} entitlements={freeTrial} />);
    const summary = screen.getByRole("region", { name: "Team summary" });
    expect(summary).not.toHaveTextContent("Active members");
    expect(summary).not.toHaveTextContent("Pending invitations");
    expect(summary).toHaveTextContent("Free trial");
  });

  test("renders nothing when there is nothing to show", () => {
    const { container } = render(<TeamSummary activeMembers={null} pendingInvites={null} entitlements={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});
