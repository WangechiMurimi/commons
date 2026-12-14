import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DEMO_SPACE_IDS } from "@/app/demo-data";
import { renderAt, stubDesktop } from "@/test/render-app";

describe("SpacePage in a shared space", () => {
  beforeEach(stubDesktop);

  it("shows who added each card, who is in the space, and what is new", async () => {
    await renderAt(`/s/${DEMO_SPACE_IDS.travels}`);

    expect(await screen.findAllByText(/^Added by Kamau$/)).not.toHaveLength(0);
    expect(
      await screen.findByText("2 new since you last opened"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "People" })).toBeInTheDocument();
  });

  it("shows who added each item in the list view", async () => {
    await renderAt(`/s/${DEMO_SPACE_IDS.travels}`);
    await userEvent.click(
      await screen.findByRole("button", { name: "List view" }),
    );

    expect(await screen.findAllByText("Added by Kamau")).toHaveLength(2);
  });

  it("offers no people controls in a personal space", async () => {
    await renderAt(`/s/${DEMO_SPACE_IDS.design}`);

    await screen.findByRole("heading", { level: 1, name: "Design" });
    expect(screen.queryByRole("button", { name: "People" })).toBeNull();
    expect(screen.queryByText(/Added by/)).not.toBeInTheDocument();
  });
});
