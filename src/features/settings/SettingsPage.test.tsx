import { QueryClient } from "@tanstack/react-query";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createInMemoryAuthRepository } from "@/features/auth/auth-repository";
import { createInMemoryNotificationsRepository } from "@/features/notifications/notifications-repository";
import { renderAt } from "@/test/render-app";
import { setupUser } from "@/test/user";

async function openSection(
  name: string,
  providers: Parameters<typeof renderAt>[1] = {},
) {
  const user = userEvent.setup();
  await renderAt("/settings", providers);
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

  it("shows a loading state, then the switches", async () => {
    const repository = createInMemoryNotificationsRepository();
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    await openSection("Notifications", {
      notificationsRepository: {
        ...repository,
        get: async () => {
          await gate;
          return repository.get();
        },
      },
    });
    expect(
      screen.getByRole("status", { name: "Loading notification settings" }),
    ).toHaveTextContent(/^Loading…$/);
    release();
    expect(
      await screen.findByRole("switch", { name: "Waiting in progress" }),
    ).toBeInTheDocument();
  });

  it("says when the notification settings can't be loaded", async () => {
    await openSection("Notifications", {
      queryClient: new QueryClient({
        defaultOptions: { queries: { retry: false } },
      }),
      notificationsRepository: {
        get: async () => {
          throw new Error("offline");
        },
        update: async () => {
          throw new Error("offline");
        },
      },
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't load your notification settings",
    );
  });

  it("says when a switch can't be saved, and keeps the old value", async () => {
    const repository = createInMemoryNotificationsRepository();
    const user = await openSection("Notifications", {
      notificationsRepository: {
        get: () => repository.get(),
        update: async () => {
          throw new Error("offline");
        },
      },
    });
    const sw = await screen.findByRole("switch", {
      name: "Waiting in progress",
    });
    await user.click(sw);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't save that change",
    );
    expect(sw).toHaveAttribute("aria-checked", "false");
  });

  describe("a failed save while another switch is saving (#194)", () => {
    // "Items expiring soon" starts first and fails late; by then "Leaving Let go" has started and
    // is still pending, so the shared mutation's own error state no longer shows the first failure.
    async function failFirstWhileSecondIsPending() {
      const repository = createInMemoryNotificationsRepository();
      const state = {
        failExpiring: true,
        failExpiringNow: () => {},
        releaseLetGo: () => {},
      };
      const update = vi.fn(
        async (patch: Parameters<typeof repository.update>[0]) => {
          if ("expiring" in patch && state.failExpiring) {
            await new Promise<void>((resolve) => {
              state.failExpiringNow = resolve;
            });
            throw new Error("offline");
          }
          if ("letGo" in patch)
            await new Promise<void>((resolve) => {
              state.releaseLetGo = resolve;
            });
          return repository.update(patch);
        },
      );
      await renderAt("/settings", {
        notificationsRepository: { get: () => repository.get(), update },
      });
      const user = setupUser();
      await user.click(
        within(screen.getByRole("navigation", { name: "Settings" })).getByRole(
          "button",
          { name: "Notifications" },
        ),
      );
      const expiring = await screen.findByRole("switch", {
        name: "Items expiring soon",
      });
      const letGo = screen.getByRole("switch", { name: "Leaving Let go" });
      await user.click(expiring);
      await user.click(letGo);
      state.failExpiringNow();
      return { user, state, expiring, letGo };
    }

    it("announces the failure, naming its switch, though another save is pending", async () => {
      const { letGo } = await failFirstWhileSecondIsPending();
      const alert = await screen.findByRole("alert");
      expect(letGo).toHaveAttribute("aria-disabled", "true");
      expect(alert).toHaveTextContent("Couldn't save that change");
      expect(alert).toHaveTextContent("Items expiring soon");
    });

    it("keeps the failure when the other save finishes, and clears it when that switch saves", async () => {
      const { user, state, expiring, letGo } =
        await failFirstWhileSecondIsPending();
      await screen.findByRole("alert");

      state.releaseLetGo();
      await waitFor(() =>
        expect(letGo).toHaveAttribute("aria-checked", "true"),
      );
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Items expiring soon",
      );

      // It is on by default, so the failed attempt to turn it off left it on.
      expect(expiring).toHaveAttribute("aria-checked", "true");
      state.failExpiring = false;
      await user.click(expiring);
      await waitFor(() =>
        expect(expiring).toHaveAttribute("aria-checked", "false"),
      );
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("announces each failed switch, not only the latest", async () => {
      const repository = createInMemoryNotificationsRepository();
      await renderAt("/settings", {
        notificationsRepository: {
          get: () => repository.get(),
          update: async () => {
            throw new Error("offline");
          },
        },
      });
      const user = setupUser();
      await user.click(
        within(screen.getByRole("navigation", { name: "Settings" })).getByRole(
          "button",
          { name: "Notifications" },
        ),
      );
      await user.click(
        await screen.findByRole("switch", { name: "Items expiring soon" }),
      );
      await user.click(
        screen.getByRole("switch", { name: "Waiting in progress" }),
      );

      await waitFor(() => expect(screen.getAllByRole("alert")).toHaveLength(2));
      const [first, second] = screen.getAllByRole("alert");
      expect(first).toHaveTextContent("Items expiring soon");
      expect(second).toHaveTextContent("Waiting in progress");
    });
  });

  it("sends one save for a double click, and leaves the other switches usable meanwhile", async () => {
    const repository = createInMemoryNotificationsRepository();
    const update = vi.fn(
      async (patch: Parameters<typeof repository.update>[0]) => {
        await new Promise((resolve) => setTimeout(resolve, 50));
        return repository.update(patch);
      },
    );
    const user = await openSection("Notifications", {
      notificationsRepository: { get: () => repository.get(), update },
    });
    const shelf = await screen.findByRole("switch", {
      name: "Waiting in progress",
    });
    const letGo = screen.getByRole("switch", { name: "Leaving Let go" });

    await user.click(shelf);
    expect(shelf).toHaveAttribute("aria-disabled", "true");
    expect(letGo).not.toHaveAttribute("aria-disabled");
    await user.click(shelf);
    await user.click(letGo);

    await waitFor(() => expect(shelf).toHaveAttribute("aria-checked", "true"));
    await waitFor(() => expect(letGo).toHaveAttribute("aria-checked", "true"));
    expect(update).toHaveBeenCalledTimes(2);
    expect(shelf).not.toHaveAttribute("aria-disabled");
  });

  it("gives another account its own defaults", async () => {
    const accounts = [
      { email: "a@commons.example", password: "commons-demo" },
      { email: "b@commons.example", password: "commons-demo" },
    ];
    const auth = createInMemoryAuthRepository({
      accounts,
      signedInAs: "a@commons.example",
    });
    const user = await openSection("Notifications", {
      authRepository: auth,
    });
    await user.click(
      await screen.findByRole("switch", { name: "Waiting in progress" }),
    );
    await waitFor(() =>
      expect(
        screen.getByRole("switch", { name: "Waiting in progress" }),
      ).toHaveAttribute("aria-checked", "true"),
    );

    await auth.signOut();
    await user.type(await screen.findByLabelText("Email"), "b@commons.example");
    await user.type(screen.getByLabelText("Password"), "commons-demo");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    await user.click(
      await screen.findByRole("link", { name: "Profile and settings" }),
    );
    await user.click(
      within(screen.getByRole("navigation", { name: "Settings" })).getByRole(
        "button",
        { name: "Notifications" },
      ),
    );
    expect(
      await screen.findByRole("switch", { name: "Waiting in progress" }),
    ).toHaveAttribute("aria-checked", "false");
  });

  describe("push permission", () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    function stubPush(permission: NotificationPermission) {
      const stub = { permission, requestPermission: vi.fn() };
      stub.requestPermission.mockImplementation(async () => {
        stub.permission = "granted";
        return "granted" as const;
      });
      vi.stubGlobal("PushManager", class {});
      vi.stubGlobal("Notification", stub);
      return stub;
    }

    const ALLOW = "Allow notifications on this device";

    it("says notifications aren't supported here and explains the disabled opt-in", async () => {
      await openSection("Notifications");
      const status = await screen.findByRole("status", {
        name: "Push permission",
      });
      expect(status).toHaveTextContent("This browser can't send push");
      const button = screen.getByRole("button", { name: ALLOW });
      expect(button).toBeDisabled();
      expect(button).toHaveAccessibleDescription(status.textContent);
      expect(await screen.findByRole("note")).toHaveTextContent(
        "Alerts won't reach this device",
      );
    });

    it("explains how to recover when permission was denied", async () => {
      stubPush("denied");
      await openSection("Notifications");
      const status = await screen.findByRole("status", {
        name: "Push permission",
      });
      expect(status).toHaveTextContent("blocked in your browser settings");
      expect(
        screen.getByRole("button", { name: ALLOW }),
      ).toHaveAccessibleDescription(status.textContent);
      expect(await screen.findByRole("note")).toHaveTextContent(
        "Alerts won't reach this device",
      );
    });

    it("asks the browser when the user opts in, then says it is allowed", async () => {
      const stub = stubPush("default");
      const user = await openSection("Notifications");
      await user.click(await screen.findByRole("button", { name: ALLOW }));
      expect(stub.requestPermission).toHaveBeenCalledOnce();
      expect(
        await screen.findByRole("button", {
          name: "Notifications allowed on this device",
        }),
      ).toBeDisabled();
      expect(
        screen.getByRole("status", { name: "Push permission" }),
      ).toHaveTextContent("Allowed on this device");
      expect(screen.queryByRole("note")).not.toBeInTheDocument();
    });

    it.each(["Items expiring soon", "Waiting in progress", "Leaving Let go"])(
      "asks the browser when %s is switched on",
      async (name) => {
        const stub = stubPush("default");
        const user = await openSection("Notifications");
        const sw = await screen.findByRole("switch", { name });
        if (sw.getAttribute("aria-checked") === "true") {
          // On by default: switch it off first, which must not ask.
          await user.click(sw);
          await waitFor(() =>
            expect(sw).toHaveAttribute("aria-checked", "false"),
          );
          expect(stub.requestPermission).not.toHaveBeenCalled();
        }
        await user.click(sw);
        await waitFor(() =>
          expect(stub.requestPermission).toHaveBeenCalledOnce(),
        );
      },
    );

    it("re-reads the permission when the user comes back to the tab", async () => {
      const stub = stubPush("denied");
      await openSection("Notifications");
      expect(
        await screen.findByRole("status", { name: "Push permission" }),
      ).toHaveTextContent("blocked");
      stub.permission = "granted";
      document.dispatchEvent(new Event("visibilitychange"));
      await waitFor(() =>
        expect(
          screen.getByRole("status", { name: "Push permission" }),
        ).toHaveTextContent("Allowed on this device"),
      );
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
