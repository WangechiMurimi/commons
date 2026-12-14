import { render } from "@testing-library/react";
import type { ComponentProps } from "react";
import { MemoryRouter } from "react-router";
import { App } from "@/app/App";
import { AppProviders } from "@/app/providers";

/** Renders the whole app, seeded with the demo data unless a repository is given, at a path. */
export function renderAt(
  path: string,
  providers: Omit<ComponentProps<typeof AppProviders>, "children"> = {},
) {
  return render(
    <AppProviders {...providers}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </AppProviders>,
  );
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
