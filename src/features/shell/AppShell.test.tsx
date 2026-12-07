import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { App } from "@/app/App";
import { AppProviders } from "@/app/providers";

function renderAt(path: string) {
  return render(
    <AppProviders>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </AppProviders>,
  );
}

// The sidebar (desktop) and the tab bar (phone) are both in the DOM; CSS shows one per breakpoint.
function mainNavs() {
  return screen.getAllByRole("navigation", { name: "Main" });
}

// The sidebar says "All spaces"; the narrower tab bar says "Spaces".
function zipLabels(navs: HTMLElement[]) {
  const [sidebar, tabBar] = navs;
  if (!sidebar || !tabBar) throw new Error("Expected two main navigations");
  return [
    [sidebar, "All spaces"],
    [tabBar, "Spaces"],
  ] as const;
}

async function openAccountMenu() {
  const user = userEvent.setup();
  const [trigger] = screen.getAllByRole("button", { name: "Account" });
  if (!trigger) throw new Error("No account button");
  await user.click(trigger);
  return { user, menu: await screen.findByRole("menu") };
}

afterEach(() => {
  localStorage.clear();
  document.documentElement.classList.remove("dark");
});

describe("AppShell", () => {
  it("links each main navigation to the spaces overview, Add to Commons and Recently Deleted", () => {
    renderAt("/");
    const navs = mainNavs();
    expect(navs).toHaveLength(2);
    for (const [nav, spacesLabel] of zipLabels(navs)) {
      const links = within(nav);
      expect(links.getByRole("link", { name: spacesLabel })).toHaveAttribute(
        "href",
        "/",
      );
      expect(
        links.getByRole("link", { name: "Add to Commons" }),
      ).toHaveAttribute("href", "/add");
      expect(
        links.getByRole("link", { name: "Recently Deleted" }),
      ).toHaveAttribute("href", "/deleted");
    }
  });

  it("marks the current section", () => {
    renderAt("/");
    for (const [nav, spacesLabel] of zipLabels(mainNavs())) {
      expect(
        within(nav).getByRole("link", { name: spacesLabel }),
      ).toHaveAttribute("aria-current", "page");
      expect(
        within(nav).getByRole("link", { name: "Recently Deleted" }),
      ).not.toHaveAttribute("aria-current");
    }
  });

  it("links the commons wordmark home on every breakpoint", () => {
    renderAt("/");
    const wordmarks = screen.getAllByRole("link", { name: "commons" });
    expect(wordmarks).toHaveLength(2);
    for (const wordmark of wordmarks) {
      expect(wordmark).toHaveAttribute("href", "/");
    }
  });

  it("renders the page inside one main landmark with a skip link to it", () => {
    renderAt("/");
    const main = screen.getByRole("main");
    expect(
      within(main).getByRole("heading", { level: 1, name: "Notes" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Skip to content" }),
    ).toHaveAttribute("href", `#${main.id}`);
  });

  it("wraps the not-found page too", () => {
    renderAt("/does-not-exist");
    expect(mainNavs()).toHaveLength(2);
  });

  it("is not shown on the sign-in page", () => {
    renderAt("/login");
    expect(
      screen.queryByRole("navigation", { name: "Main" }),
    ).not.toBeInTheDocument();
  });

  it("offers profile, settings, theme and sign out in the account menu", async () => {
    renderAt("/");
    const { menu } = await openAccountMenu();
    const items = within(menu);
    expect(items.getByRole("menuitem", { name: "Profile" })).toHaveAttribute(
      "href",
      "/profile",
    );
    expect(items.getByRole("menuitem", { name: "Settings" })).toHaveAttribute(
      "href",
      "/settings",
    );
    expect(
      items.getByRole("menuitemradio", { name: "System" }),
    ).toHaveAttribute("aria-checked", "true");
    expect(items.getByRole("menuitemradio", { name: "Light" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    expect(items.getByRole("menuitem", { name: "Sign out" })).toBeVisible();
  });

  it("switches to the dark theme and remembers it", async () => {
    renderAt("/");
    const { user, menu } = await openAccountMenu();
    await user.click(within(menu).getByRole("menuitemradio", { name: "Dark" }));
    expect(document.documentElement).toHaveClass("dark");
    expect(localStorage.getItem("commons-theme")).toBe("dark");
  });

  it("returns to the sign-in page on sign out", async () => {
    renderAt("/");
    const { user, menu } = await openAccountMenu();
    await user.click(within(menu).getByRole("menuitem", { name: "Sign out" }));
    expect(
      await screen.findByRole("heading", { level: 1, name: "Welcome back" }),
    ).toBeInTheDocument();
  });
});
