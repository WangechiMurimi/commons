import { render, screen, waitFor } from "@testing-library/react";
import type { ComponentProps } from "react";
import { MemoryRouter } from "react-router";
import { App } from "@/app/App";
import { AppProviders } from "@/app/providers";

/**
 * Renders the whole app, seeded with the demo data and signed in as the demo account
 * unless a repository is given, at a path. Resolves once the session has been read.
 */
export async function renderAt(
  path: string,
  providers: Omit<ComponentProps<typeof AppProviders>, "children"> = {},
) {
  const result = render(
    <AppProviders {...providers}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </AppProviders>,
  );
  // RequireAuth reads the session asynchronously; start every test on the settled page.
  await waitFor(() => {
    expect(
      screen.queryByText("Checking your session…"),
    ).not.toBeInTheDocument();
  });
  return result;
}

/** Makes matchMedia report a desktop width (and a light colour scheme). */
export function stubDesktop() {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: query.includes("min-width"),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}
