import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createInMemoryAuthRepository } from "@/features/auth/auth-repository";
import { renderAt } from "@/test/render-app";

async function openSection(name: string) {
  const user = userEvent.setup();
  await renderAt("/settings");
  await user.click(
    within(screen.getByRole("navigation", { name: "Settings" })).getByRole(
      "button",
      { name },
    ),
  );
  return user;
}

describe("SettingsPage", () => {
  afterEach(() => {
    localStorage.clear();
  });

  it("shows the profile with live counts and the page title", async () => {
    await renderAt("/settings");
    expect(
      screen.getByRole("heading", { level: 1, name: "Profile and settings" }),
    ).toBeInTheDocument();
    // The title is set in an effect, which can land after the heading on a busy machine.
    await waitFor(() => expect(document.title).toBe("Profile and settings"));
    const profile = screen.getByRole("region", { name: "Profile" });
    expect(await within(profile).findByText("slots free")).toBeInTheDocument();
    expect(within(profile).getByText("spaces")).toBeInTheDocument();
  });

  it("edits the name shown in the profile", async () => {
    const user = userEvent.setup();
    await renderAt("/settings");
    const field = screen.getByLabelText("Name");
    await user.clear(field);
    await user.type(field, "Amani");
    expect(
      within(screen.getByRole("region", { name: "Profile" })).getByText(
        "Amani",
      ),
    ).toBeInTheDocument();
  });

  it("switches the theme", async () => {
    const user = await openSection("Appearance");
    expect(screen.getByRole("radio", { name: "System" })).toBeChecked();
    await user.click(screen.getByRole("radio", { name: "Dark" }));
    expect(screen.getByRole("radio", { name: "Dark" })).toBeChecked();
    expect(document.documentElement).toHaveClass("dark");
  });

  it("keeps a notification switch after leaving and reopening the section", async () => {
    const user = await openSection("Notifications");
    const sw = await screen.findByRole("switch", {
      name: "Waiting in progress",
    });
    expect(sw).toHaveAttribute("aria-checked", "false");
    await user.click(sw);
    await waitFor(() => expect(sw).toHaveAttribute("aria-checked", "true"));

    const nav = within(screen.getByRole("navigation", { name: "Settings" }));
    await user.click(nav.getByRole("button", { name: "Appearance" }));
    await user.click(nav.getByRole("button", { name: "Notifications" }));
    expect(
      await screen.findByRole("switch", { name: "Waiting in progress" }),
    ).toHaveAttribute("aria-checked", "true");
  });

  describe("push permission", () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    function stubPush(permission: NotificationPermission) {
      const requestPermission = vi.fn(async () => "granted" as const);
      vi.stubGlobal("PushManager", class {});
      vi.stubGlobal("Notification", { permission, requestPermission });
      return requestPermission;
    }

    it("says notifications aren't supported here and disables the opt-in", async () => {
      await openSection("Notifications");
      expect(
        await screen.findByRole("status", { name: "Push permission" }),
      ).toHaveTextContent("This browser can't send push notifications");
      expect(
        screen.getByRole("button", {
          name: "Allow expiring-soon alerts on this device",
        }),
      ).toBeDisabled();
    });

    it("explains how to recover when permission was denied", async () => {
      stubPush("denied");
      await openSection("Notifications");
      expect(
        await screen.findByRole("status", { name: "Push permission" }),
      ).toHaveTextContent("blocked in your browser settings");
      expect(
        screen.getByRole("button", {
          name: "Allow expiring-soon alerts on this device",
        }),
      ).toBeDisabled();
    });

    it("asks the browser when the user opts in to expiring-soon alerts", async () => {
      const requestPermission = stubPush("default");
      const user = await openSection("Notifications");
      await user.click(
        await screen.findByRole("button", {
          name: "Allow expiring-soon alerts on this device",
        }),
      );
      expect(requestPermission).toHaveBeenCalledOnce();
      expect(
        await screen.findByRole("status", { name: "Push permission" }),
      ).toHaveTextContent("Allowed on this device");
    });
  });

  // Feeds are added on the Feeds page, through FeedsRepository (RSS-1).
  it("has no RSS section", async () => {
    await renderAt("/settings");
    const settings = within(
      screen.getByRole("navigation", { name: "Settings" }),
    );
    expect(
      settings.queryByRole("button", { name: "RSS subscriptions" }),
    ).not.toBeInTheDocument();
    expect(
      settings.getByRole("button", { name: "Notifications" }),
    ).toBeInTheDocument();
  });

  it("offers a working bookmarklet on desktop (CAP-3)", async () => {
    await openSection("Send to Commons setup");
    const desktop = screen
      .getByRole("heading", { name: "Desktop" })
      .closest("li");
    if (!desktop) throw new Error("Desktop card is not a list item");
    const link = within(desktop).getByRole("link", {
      name: "+ Send to Commons",
    });
    expect(link.getAttribute("href")).toMatch(
      new RegExp(`^javascript:.*${window.location.origin}/save\\?url=`),
    );
    expect(link).toHaveAccessibleDescription(/Drag this to your bookmarks bar/);
    expect(within(desktop).queryByText("Not available yet")).toBeNull();
  });

  it("lists the capacity rules", async () => {
    await openSection("Capacity and retention");
    expect(screen.getByText("30 slots")).toBeInTheDocument();
    expect(screen.getAllByText("30 days").length).toBeGreaterThan(0);
  });

  it("disables download and delete, and signs out to the sign-in page", async () => {
    const user = await openSection("Privacy and account");
    expect(
      screen.getByRole("button", { name: "Download my data" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Delete account and all data" }),
    ).toBeDisabled();
    expect(screen.getByText(/Not available yet/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Sign out" }));
    expect(
      await screen.findByRole("heading", { name: "Welcome back" }),
    ).toBeInTheDocument();
  });

  it("signs out, ending the session, and returns to sign in", async () => {
    const user = userEvent.setup();
    const authRepository = createInMemoryAuthRepository({
      accounts: [{ email: "reader@commons.test", password: "correct-horse" }],
    });
    await authRepository.signInWithPassword({
      email: "reader@commons.test",
      password: "correct-horse",
    });
    await renderAt("/settings", { authRepository });
    await user.click(
      within(screen.getByRole("navigation", { name: "Settings" })).getByRole(
        "button",
        { name: "Privacy and account" },
      ),
    );
    await user.click(screen.getByRole("button", { name: "Sign out" }));
    expect(
      await screen.findByRole("heading", { name: "Welcome back" }),
    ).toBeInTheDocument();
    expect(await authRepository.getSession()).toBeNull();
  });

  it("stays on settings and explains when sign-out fails", async () => {
    const user = userEvent.setup();
    await renderAt("/settings", {
      authRepository: {
        ...createInMemoryAuthRepository({
          accounts: [
            { email: "reader@commons.test", password: "correct-horse" },
          ],
          signedInAs: "reader@commons.test",
        }),
        signOut: () => Promise.reject(new Error("offline")),
      },
    });
    await user.click(
      within(screen.getByRole("navigation", { name: "Settings" })).getByRole(
        "button",
        { name: "Privacy and account" },
      ),
    );
    await user.click(screen.getByRole("button", { name: "Sign out" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't sign out. Please try again.",
    );
    expect(
      screen.getByRole("heading", { level: 1, name: "Profile and settings" }),
    ).toBeInTheDocument();
  });
});
