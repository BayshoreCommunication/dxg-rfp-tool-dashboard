import { render, screen, within } from "@testing-library/react";
import { SettingsAccessProvider } from "./SettingsAccessContext";
import { settingsAccessForRoles } from "./settingsAccess";
import SettingsTabs from "./SettingsTabs";

let mockPathname = "/settings";
jest.mock("next/navigation", () => ({ usePathname: () => mockPathname }));

const tabs = () => within(screen.getByRole("navigation", { name: "Settings sections" })).getAllByRole("link");
const renderAs = (roles: string[] | null) =>
  render(
    <SettingsAccessProvider value={roles ? settingsAccessForRoles(roles) : null}>
      <SettingsTabs />
    </SettingsAccessProvider>,
  );

describe("SettingsTabs", () => {
  test("shows the page title and every tab an Owner can use, in order", () => {
    mockPathname = "/settings";
    renderAs(["owner"]);
    expect(screen.getByRole("heading", { level: 1, name: "Workspace settings" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Breadcrumb" })).toHaveTextContent("WorkspaceSettings");
    expect(tabs().map((tab) => [tab.textContent, tab.getAttribute("href")])).toEqual([
      ["General", "/settings"],
      ["Security", "/settings/security"],
      ["Vendors", "/settings/vendors"],
      ["Templates", "/settings/templates"],
      ["Plan & billing", "/settings/billing"],
      ["Usage", "/settings/usage"],
    ]);
    expect(screen.getByRole("link", { name: "General" })).toHaveAttribute("aria-current", "page");
  });

  test.each([["organization_admin"], ["dxg_admin"]])("shows Usage to %s", (role) => {
    renderAs([role]);
    expect(tabs().map((tab) => tab.textContent)).toContain("Usage");
  });

  test.each([["planner"], ["team_manager"], ["dxg_producer"]])("leaves Usage out for %s", (role) => {
    renderAs([role]);
    expect(tabs().map((tab) => tab.textContent)).not.toContain("Usage");
  });

  test("leaves out Vendors, Templates and Usage for a Viewer", () => {
    renderAs(["viewer"]);
    expect(tabs().map((tab) => tab.textContent)).toEqual(["General", "Security", "Plan & billing"]);
  });

  test.each([
    ["/settings/audit", "Security"],
    ["/settings/billing", "Plan & billing"],
    ["/settings/usage", "Usage"],
  ])("marks the right tab on %s", (pathname, label) => {
    mockPathname = pathname;
    renderAs(["owner"]);
    const current = tabs().filter((tab) => tab.getAttribute("aria-current") === "page");
    expect(current.map((tab) => tab.textContent)).toEqual([label]);
  });
});
