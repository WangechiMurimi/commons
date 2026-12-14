import { screen } from "@testing-library/react";
import { renderAt } from "@/test/render-app";

describe("App routes", () => {
  it.each([
    ["/", "My spaces", "My spaces"],
    ["/let-go", "Let go", "Let go"],
    ["/spaces", "Your spaces", "Manage spaces"],
    ["/save", "Save a link", "Save a link"],
    ["/settings", "Profile and settings", "Profile and settings"],
    ["/login", "Welcome back", "Sign in"],
    ["/signup", "Create your account", "Create an account"],
  ])("renders %s with its heading and title", async (path, heading, title) => {
    await renderAt(path);
    expect(
      await screen.findByRole("heading", { level: 1, name: heading }),
    ).toBeInTheDocument();
    expect(document.title).toBe(title);
  });

  it("says when a space doesn't exist", async () => {
    await renderAt("/s/00000000-0000-4000-8000-000000000000");
    expect(
      await screen.findByRole("heading", { level: 1, name: "Space not found" }),
    ).toBeInTheDocument();
  });

  it("renders the not-found page with a way back", async () => {
    await renderAt("/nope");
    expect(
      screen.getByRole("heading", { level: 1, name: "Page not found" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Back to my spaces" }),
    ).toHaveAttribute("href", "/");
  });
});
