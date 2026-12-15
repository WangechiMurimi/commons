import { screen, within } from "@testing-library/react";
import { DEMO_SPACE_IDS } from "@/app/demo-data";
import { renderAt } from "@/test/render-app";

const nav = () => screen.getByRole("navigation", { name: "Main" });

describe("AppShell", () => {
  it("links to the four destinations from the canvas rail", async () => {
    await renderAt("/");
    const links = within(nav());
    expect(links.getByRole("link", { name: "Spaces" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(links.getByRole("link", { name: "Save a link" })).toHaveAttribute(
      "href",
      "/save",
    );
    expect(links.getByRole("link", { name: "Manage spaces" })).toHaveAttribute(
      "href",
      "/spaces",
    );
    expect(
      links.getByRole("link", { name: "Profile and settings" }),
    ).toHaveAttribute("href", "/settings");
  });

  it("links to Feeds, and marks it current on its page", async () => {
    await renderAt("/feeds");
    const link = within(nav()).getByRole("link", { name: "Feeds" });
    expect(link).toHaveAttribute("href", "/feeds");
    expect(link).toHaveAttribute("aria-current", "page");
  });

  it("hides the Feeds link while feeds aren't backed by Supabase", async () => {
    await renderAt("/", { feedsEnabled: false });
    expect(
      within(nav()).queryByRole("link", { name: "Feeds" }),
    ).not.toBeInTheDocument();
    expect(
      within(nav()).getByRole("link", { name: "Spaces" }),
    ).toBeInTheDocument();
  });

  it("has no Feeds page while feeds aren't backed by Supabase", async () => {
    await renderAt("/feeds", { feedsEnabled: false });
    expect(
      await screen.findByRole("heading", { level: 1, name: "Page not found" }),
    ).toBeInTheDocument();
  });

  it("keeps Spaces current inside a space and in Let go", async () => {
    for (const path of [`/s/${DEMO_SPACE_IDS.design}`, "/let-go"]) {
      const { unmount } = await renderAt(path);
      expect(
        within(nav()).getByRole("link", { name: "Spaces" }),
      ).toHaveAttribute("aria-current", "page");
      unmount();
    }
  });

  it("marks only the current destination", async () => {
    await renderAt("/spaces");
    const links = within(nav());
    expect(links.getByRole("link", { name: "Manage spaces" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(links.getByRole("link", { name: "Spaces" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("offers a skip link to the page's main landmark", async () => {
    await renderAt("/spaces");
    expect(
      screen.getByRole("link", { name: "Skip to content" }),
    ).toHaveAttribute("href", "#content");
    expect(screen.getByRole("main")).toHaveAttribute("id", "content");
  });

  it("does not wrap the sign-in page in the shell", async () => {
    await renderAt("/login");
    expect(
      screen.queryByRole("navigation", { name: "Main" }),
    ).not.toBeInTheDocument();
  });
});
