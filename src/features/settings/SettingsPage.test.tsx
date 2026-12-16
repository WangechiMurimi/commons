import { QueryClient } from "@tanstack/react-query";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  SAME_EMAIL_ERROR,
  UPDATE_EMAIL_ERROR,
  createInMemoryAuthRepository,
} from "@/features/auth/auth-repository";
import type { AuthRepository } from "@/features/auth/auth-repository";
import {
  ProfileServerError,
  createInMemoryProfileRepository,
} from "@/features/profile/profile-repository";
import type { ProfileRepository } from "@/features/profile/profile-repository";
import { renderAt } from "@/test/render-app";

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

  it("toggles a notification switch", async () => {
    const user = await openSection("Notifications");
    const sw = screen.getByRole("switch", { name: "Waiting in progress" });
    expect(sw).toHaveAttribute("aria-checked", "false");
    await user.click(sw);
    expect(sw).toHaveAttribute("aria-checked", "true");
  });

  it("adds and removes a feed", async () => {
    const user = await openSection("RSS subscriptions");
    await user.type(
      await screen.findByLabelText("Feed address"),
      "https://www.example.com/feed.xml",
    );
    await user.click(screen.getByRole("button", { name: "Add feed" }));
    expect(screen.getByText("example.com")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Remove example.com" }),
    );
    expect(screen.queryByText("example.com")).not.toBeInTheDocument();
  });

  it("leaves out RSS subscriptions while feeds aren't backed by Supabase", async () => {
    await renderAt("/settings", { feedsEnabled: false });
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

  it("explains a feed address that is not a web address", async () => {
    const user = await openSection("RSS subscriptions");
    await user.type(await screen.findByLabelText("Feed address"), "nonsense");
    await user.click(screen.getByRole("button", { name: "Add feed" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a web address");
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
