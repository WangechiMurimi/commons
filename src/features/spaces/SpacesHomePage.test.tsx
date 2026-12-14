import { screen } from "@testing-library/react";
import { DEMO_SPACE_IDS } from "@/app/demo-data";
import { renderAt, stubDesktop } from "@/test/render-app";

describe("SpacesHomePage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("lists spaces with slots in use on a phone", async () => {
    await renderAt("/");
    expect(
      screen.getByRole("heading", { level: 1, name: "My spaces" }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText("23 of 30 slots in use"),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Design/ })).toHaveTextContent(
      "6 waiting · 7 in progress",
    );
    expect(screen.getByRole("link", { name: /Our travels/ })).toHaveAttribute(
      "href",
      `/s/${DEMO_SPACE_IDS.travels}`,
    );
    expect(screen.getByRole("link", { name: "+ New space" })).toHaveAttribute(
      "href",
      "/spaces",
    );
  });

  it("opens the first space on desktop", async () => {
    stubDesktop();
    await renderAt("/");
    expect(
      await screen.findByRole("heading", { level: 1, name: "Design" }),
    ).toBeInTheDocument();
  });
});
