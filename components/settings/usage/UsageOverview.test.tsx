import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { usageReportFixture } from "@/lib/usage/fixtures";
import UsageOverview from "./UsageOverview";

describe("UsageOverview", () => {
  test("shows totals, months newest first, features and members, former and unlinked ones marked", () => {
    render(<UsageOverview report={usageReportFixture()} months={3} />);
    expect(screen.getByRole("heading", { name: "Oct 2026 – Dec 2026" })).toBeInTheDocument();
    expect(screen.getByText("AI credits used").nextSibling).toHaveTextContent("80");
    expect(screen.getByText("Credit corrections by RFPilot").nextSibling).toHaveTextContent("-15");
    const months = within(screen.getByRole("region", { name: "By month" })).getAllByRole("rowheader").map((cell) => cell.textContent);
    expect(months).toEqual(["Dec 2026", "Nov 2026", "Oct 2026"]);
    expect(within(screen.getByRole("region", { name: "AI credits by feature" })).getByText("Proposal chat")).toBeInTheDocument();
    const members = within(screen.getByRole("region", { name: "By member" }));
    expect(members.getByRole("rowheader", { name: /Lee Left/ })).toHaveTextContent("Former member");
    expect(members.getByRole("rowheader", { name: "Not linked to a member" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "3 months" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "12 months" })).toHaveAttribute("href", "/settings/usage?months=12");
  });

  test("an empty period says so, and there is nothing to download", () => {
    render(<UsageOverview report={usageReportFixture({ byFeature: [], byMember: [], lines: [] })} months={6} />);
    expect(screen.getByText("No AI credits used in this period.")).toBeInTheDocument();
    expect(screen.getByText("No members to show.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download CSV" })).toBeDisabled();
  });

  test("Download CSV saves the report from the browser", async () => {
    const created: Blob[] = [];
    const createObjectURL = jest.fn((blob: Blob) => { created.push(blob); return "blob:usage"; });
    Object.assign(URL, { createObjectURL, revokeObjectURL: jest.fn() });
    const click = jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    render(<UsageOverview report={usageReportFixture()} months={3} />);
    await userEvent.click(screen.getByRole("button", { name: "Download CSV" }));
    expect(click).toHaveBeenCalled();
    expect(created[0].type).toBe("text/csv;charset=utf-8");
    const text = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsText(created[0]);
    });
    expect(text).toMatch(/^\uFEFF?"Month","Member"/);
    click.mockRestore();
  });
});
