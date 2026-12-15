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
