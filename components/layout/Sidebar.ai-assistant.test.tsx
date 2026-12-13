import { signOutAction } from "@/app/actions/auth";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { getEntitlementsAction } from "@/app/actions/entitlements";
import { SettingsAccessProvider } from "@/components/settings/SettingsAccessContext";
import { settingsAccessForRoles } from "@/components/settings/settingsAccess";
import Sidebar from "./Sidebar";

jest.mock("next/navigation", () => ({
  usePathname: () => "/dashboard",
}));
jest.mock("@/app/actions/auth", () => ({
  signOutAction: jest.fn(),
}));
jest.mock("@/app/actions/notification", () => ({
  getNotificationSocketConfigAction: jest
    .fn()
    .mockResolvedValue({ success: false }),
  getUnreadNotificationCountAction: jest
    .fn()
    .mockResolvedValue({ success: true, unreadCount: 0 }),
}));
jest.mock("@/app/actions/vendorResponse", () => ({
  getVendorUnreadCountAction: jest.fn().mockResolvedValue(0),
}));
jest.mock("@/app/actions/entitlements", () => ({
  getEntitlementsAction: jest.fn().mockResolvedValue({ success: true, data: null }),
}));
jest.mock("@/app/actions/supportDesk", () => ({
  getSupportUnreadCountAction: jest.fn().mockResolvedValue(0),
}));
jest.mock("@/config/navigation", () => ({
  navigationConfig: [
    {
      id: "proposals",
      title: "Proposals",
      href: "/proposals",
      icon: <span aria-hidden>P</span>,
    },
    {
      id: "vendor-responses",
      title: "Vendor Responses",
      href: "/vendor-responses",
      icon: <span aria-hidden>V</span>,
    },
    {
      id: "support",
      title: "Support",
      href: "/support",
      icon: <span aria-hidden>S</span>,
    },
  ],
}));

describe("Sidebar AI Assistant launcher", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test("opens the dialog from the Help group without adding a route link", () => {
    const onOpenAssistant = jest.fn();
    render(
      <Sidebar
        assistantOpen
        onOpenAssistant={onOpenAssistant}
      />,
    );
    const launcher = screen.getByRole("button", {
      name: "Hide AI Assistant popup",
    });
    expect(launcher).toHaveAttribute("aria-haspopup", "dialog");
    expect(launcher).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.queryByRole("link", { name: /AI Assistant/ }),
    ).not.toBeInTheDocument();

    fireEvent.click(launcher);
    expect(onOpenAssistant).toHaveBeenCalledTimes(1);

    expect(screen.getByRole("group", { name: "Help" })).toContainElement(launcher);
  });

  test("shows the signed-in user and account actions in the profile menu", async () => {
    const mockedSignOutAction = jest.mocked(signOutAction);
    mockedSignOutAction.mockResolvedValue({
      success: true,
      message: "Signed out successfully",
    });

    render(
      <Sidebar
        currentUser={{
          name: "Akib Rahman",
          email: "akib.swop@gmail.com",
        }}
      />,
    );

    const accountButton = screen.getByRole("button", {
      name: "Open account menu for Akib Rahman",
    });
    expect(accountButton).toHaveTextContent("AR");
    // The card shows who is signed in before it is opened.
    expect(accountButton).toHaveTextContent("Akib Rahman");
    expect(accountButton).toHaveTextContent("akib.swop@gmail.com");

    fireEvent.click(accountButton);

    expect(screen.queryByText("Administrator")).not.toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Notifications" })).toHaveAttribute(
      "href",
      "/notification",
    );
    // Organization pages and account settings live in the Settings dialog only.
    for (const duplicate of ["Users", "Teams", "Vendors", "Templates", "Account security", "Account details"]) {
      expect(screen.queryByRole("menuitem", { name: duplicate })).not.toBeInTheDocument();
    }

    // The theme switch flips the page and remembers the choice, and the menu stays open.
    const darkMode = screen.getByRole("menuitemcheckbox", { name: "Dark mode" });
    expect(darkMode).toHaveAttribute("aria-checked", "false");
    fireEvent.click(darkMode);
    expect(document.documentElement).toHaveClass("dark");
    expect(window.localStorage.getItem("rfpilot:theme")).toBe("dark");
    await waitFor(() => expect(darkMode).toHaveAttribute("aria-checked", "true"));
    fireEvent.click(darkMode);
    expect(document.documentElement).not.toHaveClass("dark");
    expect(window.localStorage.getItem("rfpilot:theme")).toBe("light");

    const signOutButton = screen.getByRole("menuitem", { name: "Sign out" });
    expect(signOutButton).toHaveTextContent("Sign out");

    fireEvent.click(signOutButton);

    await waitFor(() => {
      expect(mockedSignOutAction).toHaveBeenCalledTimes(1);
      expect(signOutButton).toBeDisabled();
      expect(signOutButton).toHaveTextContent("Signing out");
    });
  });

  test("groups Team and Settings under Workspace, Support under Help, and collapses to icons", () => {
    const onToggleCollapsed = jest.fn();
    const { rerender } = render(
      <Sidebar onToggleCollapsed={onToggleCollapsed} />,
    );

    const workspace = screen.getByRole("group", { name: "Workspace" });
    expect(within(workspace).getByRole("link", { name: "Team" })).toHaveAttribute("href", "/settings/users");
    expect(within(workspace).getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/settings");
    const help = screen.getByRole("group", { name: "Help" });
    expect(within(help).getByRole("link", { name: "Support" })).toHaveAttribute("href", "/support");
    // Support is not one of the main navigation rows.
    const mainLinks = screen
      .getByRole("navigation", { name: "Primary navigation" })
      .querySelectorAll(":scope > a");
    expect(Array.from(mainLinks).map((link) => link.getAttribute("href"))).toEqual(["/proposals", "/vendor-responses"]);

    fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(onToggleCollapsed).toHaveBeenCalledTimes(1);

    rerender(<Sidebar collapsed onToggleCollapsed={onToggleCollapsed} />);
    expect(screen.getByRole("link", { name: "Settings" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Team" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Expand sidebar" })).toBeInTheDocument();
  });

  test("shows the plan card from the entitlements and the member's role on the account card", async () => {
    jest.mocked(getEntitlementsAction).mockResolvedValueOnce({
      success: true,
      message: "",
      data: {
        plan: "free_trial",
        exempt: false,
        rfps: { created: 1, limit: 2, remaining: 1, canCreate: true },
        features: { vendorResponses: false, proposalIntelligence: false },
      },
    });
    render(
      <SettingsAccessProvider value={settingsAccessForRoles(["owner"])}>
        <Sidebar currentUser={{ name: "Alex Morgan", email: "alex@example.com" }} />
      </SettingsAccessProvider>,
    );

    const card = await screen.findByRole("region", { name: "Your plan" });
    expect(card).toHaveTextContent("Free trial");
    expect(card).toHaveTextContent("1 of 2 proposals used");
    expect(within(card).getByRole("link", { name: "Upgrade" })).toHaveAttribute("href", "/support");
    expect(screen.getByRole("button", { name: "Open account menu for Alex Morgan" })).toHaveTextContent("Owner");
  });

  test("shows the plan card in the mobile account menu and closes the menu on Upgrade", async () => {
    jest.mocked(getEntitlementsAction).mockResolvedValueOnce({
      success: true,
      message: "",
      data: {
        plan: "free_trial",
        exempt: false,
        rfps: { created: 2, limit: 2, remaining: 0, canCreate: false },
        features: { vendorResponses: false, proposalIntelligence: false },
      },
    });
    render(
      <SettingsAccessProvider value={settingsAccessForRoles(["organization_admin"])}>
        <Sidebar currentUser={{ name: "Alex Morgan", email: "alex@example.com" }} />
      </SettingsAccessProvider>,
    );
    // Both the sidebar and the mobile menu read the same answer.
    await screen.findByRole("region", { name: "Your plan" });

    fireEvent.click(screen.getByRole("button", { name: "Open mobile account menu for Alex Morgan" }));
    const panel = document.getElementById("mobile-account-menu-panel") as HTMLElement;
    const card = within(panel).getByRole("region", { name: "Your plan" });
    expect(card).toHaveTextContent("2 of 2 proposals used");
    fireEvent.click(within(card).getByRole("link", { name: "Upgrade" }));
    expect(document.getElementById("mobile-account-menu-panel")).toBeNull();
  });

  test("leaves the plan card out of the mobile account menu when the plan is unknown", () => {
    render(<Sidebar currentUser={{ name: "Alex Morgan" }} />);
    fireEvent.click(screen.getByRole("button", { name: "Open mobile account menu for Alex Morgan" }));
    const panel = document.getElementById("mobile-account-menu-panel") as HTMLElement;
    expect(within(panel).queryByRole("region", { name: "Your plan" })).not.toBeInTheDocument();
  });

  test("provides compact navigation controls for small screens", () => {
    render(<Sidebar onOpenAssistant={jest.fn()} />);

    expect(
      screen.getByRole("navigation", { name: "Mobile primary navigation" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "Open AI Assistant from mobile navigation",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "Open mobile account menu for Your account",
      }),
    ).toBeInTheDocument();
  });

  test("keeps the existing mobile header and bottom navigation", () => {
    render(<Sidebar onOpenAssistant={jest.fn()} />);

    expect(
      screen.getByRole("navigation", { name: "Mobile primary navigation" }),
    ).not.toHaveClass("hidden");
    expect(
      screen.getAllByRole("link", { name: "Go to dashboard" }),
    ).toHaveLength(2);
    expect(
      screen.queryByRole("button", { name: "Open navigation menu" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Start a new proposal conversation" }),
    ).not.toBeInTheDocument();
  });

  test("gives the short Vendor label in the bottom bar its full name", () => {
    render(<Sidebar />);
    const mobileNav = screen.getByRole("navigation", {
      name: "Mobile primary navigation",
    });
    const vendor = within(mobileNav).getByRole("link", {
      name: "Vendor Responses",
    });
    expect(vendor).toHaveTextContent("Vendor");
    expect(vendor).toHaveAttribute("href", "/vendor-responses");
  });
});
