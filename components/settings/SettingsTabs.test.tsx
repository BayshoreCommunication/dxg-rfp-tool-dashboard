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
    expect(tabs().map((tab) => [tab.textContent, tab.getAttribute("href")])).toEqual([
      ["General", "/settings"],
      ["Team & access", "/settings/users"],
      ["Security", "/settings/security"],
      ["Vendors", "/settings/vendors"],
      ["Templates", "/settings/templates"],
      ["Plan & billing", "/settings/billing"],
    ]);
    expect(screen.getByRole("link", { name: "General" })).toHaveAttribute("aria-current", "page");
  });

  test("leaves out Vendors and Templates for a Viewer", () => {
    renderAs(["viewer"]);
    expect(tabs().map((tab) => tab.textContent)).toEqual(["General", "Team & access", "Security", "Plan & billing"]);
  });

  test.each([
    ["/settings/teams", "Team & access"],
    ["/settings/users", "Team & access"],
    ["/settings/audit", "Security"],
    ["/settings/billing", "Plan & billing"],
  ])("marks the right tab on %s", (pathname, label) => {
    mockPathname = pathname;
    renderAs(["owner"]);
    const current = tabs().filter((tab) => tab.getAttribute("aria-current") === "page");
    expect(current.map((tab) => tab.textContent)).toEqual([label]);
  });
});
