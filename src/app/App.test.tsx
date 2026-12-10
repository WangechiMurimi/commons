import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { App } from "./App";
import { AppProviders } from "./providers";

function renderAt(path: string) {
  return render(
    <AppProviders>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </AppProviders>,
  );
}

describe("App routes", () => {
  it("renders the Notes heading at /", () => {
    renderAt("/");
    expect(
      screen.getByRole("heading", { level: 1, name: "Notes" }),
    ).toBeInTheDocument();
  });

  it("sets the document title to Notes at /", () => {
    renderAt("/");
    expect(document.title).toBe("Notes");
  });

  it("renders the sign-in page at /login", () => {
    renderAt("/login");
    expect(
      screen.getByRole("heading", { level: 1, name: "Welcome back" }),
    ).toBeInTheDocument();
  });

  it("sets the document title to Sign in at /login", () => {
    renderAt("/login");
    expect(document.title).toBe("Sign in");
  });

  it("renders Let go with an empty state at /deleted", () => {
    renderAt("/deleted");
    expect(
      screen.getByRole("heading", { level: 1, name: "Let go" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Nothing here")).toBeInTheDocument();
    expect(document.title).toBe("Let go");
  });

  it("renders Manage spaces at /spaces", () => {
    renderAt("/spaces");
    expect(
      screen.getByRole("heading", { level: 1, name: "Your spaces" }),
    ).toBeInTheDocument();
    expect(document.title).toBe("Manage spaces");
  });

  it("renders Add to Commons at /add", () => {
    renderAt("/add");
    expect(
      screen.getByRole("heading", { level: 1, name: "Add to Commons" }),
    ).toBeInTheDocument();
    expect(document.title).toBe("Add to Commons");
  });

  it("sets the document title to Page not found for unknown routes", () => {
    renderAt("/does-not-exist");
    expect(document.title).toBe("Page not found");
  });

  it("renders a not-found page for unknown routes", () => {
    renderAt("/does-not-exist");
    expect(
      screen.getByRole("heading", { name: "Page not found" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to notes" })).toHaveAttribute(
      "href",
      "/",
    );
  });
});
