import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { App } from "@/app/App";
import { AppProviders } from "@/app/providers";
import { THEME_STORAGE_KEY } from "./theme";

function renderAt(path: string) {
  return render(
    <AppProviders>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </AppProviders>,
  );
}

// The desktop side column and the phone tab bar are both in the DOM; CSS shows one per breakpoint.
// The side column says "All spaces" and the tab bar "Spaces" for the same destination.
const SPACES_LINK = /^(All spaces|Spaces)$/;

function mainNavs() {
  return screen.getAllByRole("navigation", { name: "Main" });
}

function stubColorScheme(prefersDark: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: prefersDark,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

async function openAccountMenu() {
  const user = userEvent.setup();
  const trigger = screen.getAllByRole("button", { name: "Account" })[0];
  if (!trigger) throw new Error("Account button not found");
  await user.click(trigger);
  return { user, menu: await screen.findByRole("menu") };
}

describe("AppShell", () => {
  beforeEach(() => {
    localStorage.clear();
    stubColorScheme(false);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    document.documentElement.classList.remove("dark");
  });

  it("links to Spaces, Add to Commons and Let go in every main navigation", () => {
    renderAt("/");
    const navs = mainNavs();
    expect(navs).toHaveLength(2);
    for (const nav of navs) {
      const links = within(nav);
      expect(links.getByRole("link", { name: SPACES_LINK })).toHaveAttribute(
        "href",
        "/",
      );
      expect(
        links.getByRole("link", { name: "Add to Commons" }),
      ).toHaveAttribute("href", "/add");
      expect(links.getByRole("link", { name: "Let go" })).toHaveAttribute(
        "href",
        "/deleted",
      );
    }
  });

  it("links to Manage spaces in every main navigation", () => {
    renderAt("/");
    for (const nav of mainNavs()) {
      expect(
        within(nav).getByRole("link", { name: "Manage spaces" }),
      ).toHaveAttribute("href", "/spaces");
    }
  });

  it("marks the current page in the navigation", () => {
    renderAt("/deleted");
    for (const nav of mainNavs()) {
      expect(within(nav).getByRole("link", { name: "Let go" })).toHaveAttribute(
        "aria-current",
        "page",
      );
      expect(
        within(nav).getByRole("link", { name: SPACES_LINK }),
      ).not.toHaveAttribute("aria-current");
    }
  });

  it("labels the desktop link All spaces and the phone tab Spaces", () => {
    renderAt("/");
    const names = mainNavs().map(
      (nav) => within(nav).getByRole("link", { name: SPACES_LINK }).textContent,
    );
    expect(names).toEqual(["All spaces", "Spaces"]);
  });

  it("links the commons wordmark home on every layout", () => {
    renderAt("/deleted");
    const wordmarks = screen.getAllByRole("link", { name: "commons" });
    expect(wordmarks).toHaveLength(2);
    for (const wordmark of wordmarks) {
      expect(wordmark).toHaveAttribute("href", "/");
    }
  });

  it("renders the page inside a single main landmark", () => {
    renderAt("/");
    const main = screen.getByRole("main");
    expect(
      within(main).getByRole("heading", { level: 1, name: "Notes" }),
    ).toBeInTheDocument();
  });

  it("shows an empty state when the account has no spaces", () => {
    renderAt("/");
    expect(screen.getByText("No spaces yet")).toBeInTheDocument();
  });

  it("groups the theme choices under a Theme label in the account menu", async () => {
    renderAt("/");
    const { menu } = await openAccountMenu();
    const themes = within(menu).getByRole("group", { name: "Theme" });
    expect(
      within(themes)
        .getAllByRole("menuitemradio")
        .map((item) => item.textContent),
    ).toEqual(["Light", "Dark", "System"]);
  });

  it("offers profile, settings, theme and sign out in the account menu", async () => {
    renderAt("/");
    const { menu } = await openAccountMenu();
    const items = within(menu);
    expect(items.getByRole("menuitem", { name: "Profile" })).toBeVisible();
    expect(items.getByRole("menuitem", { name: "Settings" })).toBeVisible();
    expect(items.getByRole("menuitem", { name: "Sign out" })).toBeVisible();
    expect(
      items.getByRole("menuitemradio", { name: "System" }),
    ).toHaveAttribute("aria-checked", "true");
  });

  it("switches to the dark theme and remembers the choice", async () => {
    renderAt("/");
    const { user, menu } = await openAccountMenu();
    await user.click(within(menu).getByRole("menuitemradio", { name: "Dark" }));
    expect(document.documentElement).toHaveClass("dark");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
  });

  it("follows the system colour scheme by default", () => {
    stubColorScheme(true);
    renderAt("/");
    expect(document.documentElement).toHaveClass("dark");
  });

  it("signs out to the sign-in page", async () => {
    renderAt("/");
    const { user, menu } = await openAccountMenu();
    await user.click(within(menu).getByRole("menuitem", { name: "Sign out" }));
    expect(
      await screen.findByRole("heading", { level: 1, name: "Welcome back" }),
    ).toBeInTheDocument();
  });

  it("does not wrap the sign-in page in the shell", () => {
    renderAt("/login");
    expect(
      screen.queryByRole("navigation", { name: "Main" }),
    ).not.toBeInTheDocument();
  });
});
