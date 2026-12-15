import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAt } from "@/test/render-app";

describe("ShortcutSetupPage", () => {
  it("lists the setup steps in order under a page title", async () => {
    await renderAt("/settings/shortcut");
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Send to Commons on iPhone and iPad",
      }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(document.title).toBe("Send to Commons on iPhone and iPad"),
    );
    const steps = within(screen.getByRole("list", { name: "Setup steps" }));
    expect(steps.getAllByRole("listitem")).toHaveLength(3);
    expect(
      steps.getByRole("heading", { name: "Create your key" }),
    ).toBeInTheDocument();
    for (const number of ["1", "2", "3"]) {
      expect(steps.getByText(number)).toBeVisible();
    }
  });

  it("says plainly that the shortcut isn't available yet", async () => {
    await renderAt("/settings/shortcut");
    expect(screen.getByText(/^Not available yet\./)).toBeInTheDocument();
    expect(screen.queryByText(/appears in the share sheet/)).toBeNull();
  });

  it("marks the shortcut step as not available yet", async () => {
    await renderAt("/settings/shortcut");
    const step = screen
      .getByRole("heading", { name: "Add the shortcut" })
      .closest("li");
    expect(step).toHaveTextContent("Not available yet");
  });

  it("marks the key step as not available yet", async () => {
    await renderAt("/settings/shortcut");
    const button = screen.getByRole("button", { name: "Create key" });
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription("Not available yet");
  });

  it("links back to Settings", async () => {
    await renderAt("/settings/shortcut");
    expect(
      screen.getByRole("link", { name: "Back to settings" }),
    ).toHaveAttribute("href", "/settings");
  });

  it("is reached from Send to Commons setup in Settings", async () => {
    const user = userEvent.setup();
    await renderAt("/settings");
    await user.click(
      within(screen.getByRole("navigation", { name: "Settings" })).getByRole(
        "button",
        { name: "Send to Commons setup" },
      ),
    );
    await user.click(screen.getByRole("link", { name: "Set up the shortcut" }));
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Send to Commons on iPhone and iPad",
      }),
    ).toBeInTheDocument();
  });
});
