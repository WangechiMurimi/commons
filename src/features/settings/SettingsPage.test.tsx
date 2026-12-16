import { QueryClient } from "@tanstack/react-query";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  SAME_EMAIL_ERROR,
  UPDATE_EMAIL_ERROR,
  createInMemoryAuthRepository,
} from "@/features/auth/auth-repository";
import type { AuthRepository } from "@/features/auth/auth-repository";
import { createInMemoryNotificationsRepository } from "@/features/notifications/notifications-repository";
import {
  ProfileServerError,
  createInMemoryProfileRepository,
} from "@/features/profile/profile-repository";
import type { ProfileRepository } from "@/features/profile/profile-repository";
import { renderAt } from "@/test/render-app";
import { setupUser } from "@/test/user";

const EMAIL = "reader@commons.test";
const NEW_EMAIL = "new-reader@commons.test";

function signedIn(
  accounts = [{ email: EMAIL, password: "correct-horse" }],
): AuthRepository {
  return createInMemoryAuthRepository({ accounts, signedInAs: EMAIL });
}

/** Settings on the personal section, with no query retries so errors show at once. */
async function renderPersonal({
  profileRepository = createInMemoryProfileRepository({ name: "Amani" }),
  authRepository = signedIn(),
}: {
  profileRepository?: ProfileRepository;
  authRepository?: AuthRepository;
} = {}) {
  const user = userEvent.setup();
  await renderAt("/settings", {
    profileRepository,
    authRepository,
    queryClient: new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    }),
  });
  return { user, profileRepository, authRepository };
}

/** The status line of the form a field belongs to; each profile form has its own. */
function statusOf(field: HTMLElement) {
  const form = field.closest("form");
  if (!form) throw new Error("The field is not in a form");
  return within(form).getByRole("status");
}

const REQUESTED = `We sent confirmation links to ${EMAIL} and ${NEW_EMAIL}. Your email changes once you follow both. Until then, sign in with ${EMAIL}.`;

function profileCard() {
  return within(screen.getByRole("region", { name: "Profile" }));
}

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

  describe("name (ACC-1)", () => {
    it("shows the saved name in the field and the profile", async () => {
      await renderPersonal();
      expect(await screen.findByLabelText("Name")).toHaveValue("Amani");
      expect(profileCard().getByText("Amani")).toBeInTheDocument();
    });

    it("waits for the name before it can be edited", async () => {
      await renderPersonal({
        profileRepository: {
          ...createInMemoryProfileRepository(),
          get: () => new Promise(() => {}),
        },
      });
      expect(screen.getByLabelText("Name")).toBeDisabled();
      expect(screen.getByRole("button", { name: "Save name" })).toBeDisabled();
    });

    it("explains when the name can't be read, and tries again", async () => {
      const working = createInMemoryProfileRepository({ name: "Amani" });
      const get = vi
        .fn<ProfileRepository["get"]>()
        .mockRejectedValueOnce(new ProfileServerError())
        .mockImplementation(() => working.get());
      const { user } = await renderPersonal({
        profileRepository: { ...working, get },
      });
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Couldn't load your name.",
      );
      expect(screen.getByLabelText("Name")).toBeDisabled();
      await user.click(screen.getByRole("button", { name: "Try again" }));
      expect(await screen.findByLabelText("Name")).toHaveValue("Amani");
      await waitFor(() => expect(screen.getByLabelText("Name")).toBeEnabled());
    });

    it("saves a new name and shows it in the profile", async () => {
      const { user, profileRepository } = await renderPersonal();
      const field = await screen.findByLabelText("Name");
      await waitFor(() => expect(field).toHaveValue("Amani"));
      await user.clear(field);
      await user.type(field, "  Wanjiru ");
      // Nothing changes until the name is saved.
      expect(profileCard().getByText("Amani")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Save name" }));
      await waitFor(() =>
        expect(statusOf(field)).toHaveTextContent("Name saved."),
      );
      expect(profileCard().getByText("Wanjiru")).toBeInTheDocument();
      expect(field).toHaveValue("Wanjiru");
      expect(await profileRepository.get()).toEqual({ name: "Wanjiru" });
    });

    it("explains a blank name beside the field and saves nothing", async () => {
      const updateName = vi.fn<ProfileRepository["updateName"]>();
      const { user } = await renderPersonal({
        profileRepository: {
          ...createInMemoryProfileRepository({ name: "Amani" }),
          updateName,
        },
      });
      const field = await screen.findByLabelText("Name");
      await waitFor(() => expect(field).toHaveValue("Amani"));
      await user.clear(field);
      await user.click(screen.getByRole("button", { name: "Save name" }));
      expect(field).toHaveAttribute("aria-invalid", "true");
      expect(field).toHaveAccessibleDescription("Name is required");
      expect(updateName).not.toHaveBeenCalled();
    });

    it("explains when the name can't be saved, keeping what was typed", async () => {
      const { user } = await renderPersonal({
        profileRepository: {
          ...createInMemoryProfileRepository({ name: "Amani" }),
          updateName: () => Promise.reject(new ProfileServerError()),
        },
      });
      const field = await screen.findByLabelText("Name");
      await waitFor(() => expect(field).toHaveValue("Amani"));
      await user.type(field, " W");
      await user.click(screen.getByRole("button", { name: "Save name" }));
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Couldn't save your name. Try again.",
      );
      expect(field).toHaveAttribute("aria-invalid", "true");
      expect(field).toHaveAccessibleDescription(
        "Couldn't save your name. Try again.",
      );
      expect(statusOf(field)).toBeEmptyDOMElement();
      expect(field).toHaveValue("Amani W");
      expect(profileCard().getByText("Amani")).toBeInTheDocument();
    });
  });

  describe("email (ACC-1)", () => {
    it("shows the signed-in email", async () => {
      await renderPersonal();
      expect(await screen.findByLabelText("Email")).toHaveValue(EMAIL);
    });

    // Secure email change (double_confirm_changes) mails both addresses and
    // needs both links followed, so the message names both inboxes.
    it("asks to confirm from both inboxes, keeping the current email", async () => {
      const { user, authRepository } = await renderPersonal();
      const field = await screen.findByLabelText("Email");
      await user.clear(field);
      await user.type(field, NEW_EMAIL);
      await user.click(screen.getByRole("button", { name: "Change email" }));
      await waitFor(() => expect(statusOf(field)).toHaveTextContent(REQUESTED));
      expect(field).toHaveValue(EMAIL);
      expect(await authRepository.getSession()).toMatchObject({
        email: EMAIL,
      });
    });

    it("answers a taken email exactly as it answers a free one", async () => {
      const { user } = await renderPersonal({
        authRepository: signedIn([
          { email: EMAIL, password: "correct-horse" },
          { email: NEW_EMAIL, password: "correct-horse" },
        ]),
      });
      const field = await screen.findByLabelText("Email");
      await user.clear(field);
      await user.type(field, NEW_EMAIL);
      await user.click(screen.getByRole("button", { name: "Change email" }));
      await waitFor(() => expect(statusOf(field)).toHaveTextContent(REQUESTED));
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    // The first request is still pending, so its steps stay whatever happens next.
    it("keeps the email steps after a later request fails", async () => {
      const auth = signedIn();
      const { user } = await renderPersonal({ authRepository: auth });
      const field = await screen.findByLabelText("Email");
      await user.clear(field);
      await user.type(field, NEW_EMAIL);
      await user.click(screen.getByRole("button", { name: "Change email" }));
      await waitFor(() => expect(statusOf(field)).toHaveTextContent(REQUESTED));

      await user.clear(field);
      await user.type(field, "nope");
      await user.click(screen.getByRole("button", { name: "Change email" }));
      expect(field).toHaveAttribute("aria-invalid", "true");
      expect(statusOf(field)).toHaveTextContent(REQUESTED);

      vi.spyOn(auth, "updateEmail").mockRejectedValue(
        new Error(UPDATE_EMAIL_ERROR),
      );
      await user.clear(field);
      await user.type(field, "other@commons.test");
      await user.click(screen.getByRole("button", { name: "Change email" }));
      expect(await screen.findByRole("alert")).toHaveTextContent(
        UPDATE_EMAIL_ERROR,
      );
      expect(statusOf(field)).toHaveTextContent(REQUESTED);
    });

    it("keeps the email steps when a name is saved afterwards", async () => {
      const { user } = await renderPersonal();
      const email = await screen.findByLabelText("Email");
      await user.clear(email);
      await user.type(email, NEW_EMAIL);
      await user.click(screen.getByRole("button", { name: "Change email" }));
      await waitFor(() => expect(statusOf(email)).toHaveTextContent(REQUESTED));

      const name = screen.getByLabelText("Name");
      await waitFor(() => expect(name).toHaveValue("Amani"));
      await user.type(name, " W");
      await user.click(screen.getByRole("button", { name: "Save name" }));
      await waitFor(() =>
        expect(statusOf(name)).toHaveTextContent("Name saved."),
      );
      expect(statusOf(email)).toHaveTextContent(REQUESTED);
    });

    it("explains an invalid email beside the field and sends nothing", async () => {
      const auth = signedIn();
      const updateEmail = vi.spyOn(auth, "updateEmail");
      const { user } = await renderPersonal({ authRepository: auth });
      const field = await screen.findByLabelText("Email");
      await user.clear(field);
      await user.type(field, "nope");
      await user.click(screen.getByRole("button", { name: "Change email" }));
      expect(field).toHaveAttribute("aria-invalid", "true");
      expect(field).toHaveAccessibleDescription("Enter a valid email address");
      expect(updateEmail).not.toHaveBeenCalled();
    });

    it.each([
      ["the current email", SAME_EMAIL_ERROR, SAME_EMAIL_ERROR],
      ["any failure", UPDATE_EMAIL_ERROR, UPDATE_EMAIL_ERROR],
      [
        "an unexpected error",
        "relation users does not exist",
        UPDATE_EMAIL_ERROR,
      ],
    ])("explains %s with a fixed message", async (_, thrown, shown) => {
      const auth = signedIn();
      vi.spyOn(auth, "updateEmail").mockRejectedValue(new Error(thrown));
      const { user } = await renderPersonal({ authRepository: auth });
      const field = await screen.findByLabelText("Email");
      await user.clear(field);
      await user.type(field, NEW_EMAIL);
      await user.click(screen.getByRole("button", { name: "Change email" }));
      expect(await screen.findByRole("alert")).toHaveTextContent(shown);
      expect(field).toHaveAttribute("aria-invalid", "true");
      expect(statusOf(field)).toBeEmptyDOMElement();
    });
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
