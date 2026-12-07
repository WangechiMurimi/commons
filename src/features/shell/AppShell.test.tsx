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

// The desktop sidebar and the phone tab bar are both in the DOM; CSS shows one per breakpoint.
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

  it("links to Spaces, Add to Commons and Recently Deleted in every main navigation", () => {
    renderAt("/");
    const navs = mainNavs();
    expect(navs).toHaveLength(2);
    for (const nav of navs) {
      const links = within(nav);
      expect(links.getByRole("link", { name: "Spaces" })).toHaveAttribute(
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

  it("marks the current page in the navigation", () => {
    renderAt("/deleted");
    for (const nav of mainNavs()) {
      expect(
        within(nav).getByRole("link", { name: "Recently Deleted" }),
      ).toHaveAttribute("aria-current", "page");
      expect(
        within(nav).getByRole("link", { name: "Spaces" }),
      ).not.toHaveAttribute("aria-current");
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
