import { screen, within } from "@testing-library/react";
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

  describe("the demo's sharing data agrees with its spaces and items", () => {
    const panel = () =>
      screen.getByRole("complementary", { name: "My spaces" });

    it("lists everyone who added an item as a member", async () => {
      await renderAt(`/s/${DEMO_SPACE_IDS.travels}`);
      await userEvent.click(
        await screen.findByRole("button", { name: "People" }),
      );
      const members = await screen.findByRole("list", { name: "Members" });
      expect(await within(members).findByText("Kamau")).toBeInTheDocument();
    });

    it("drops a space from the list once the reader leaves it", async () => {
      await renderAt(`/s/${DEMO_SPACE_IDS.club}`);
      expect(
        await within(panel()).findByRole("link", { name: /Book club/ }),
      ).toBeInTheDocument();
      await userEvent.click(
        await screen.findByRole("button", { name: "People" }),
      );
      await userEvent.click(
        await screen.findByRole("button", { name: "Leave space" }),
      );
      await userEvent.click(
        screen.getByRole("button", { name: "Leave Book club" }),
      );

      await vi.waitFor(() =>
        expect(
          within(panel()).queryByRole("link", { name: /Book club/ }),
        ).not.toBeInTheDocument(),
      );
    });
  });

  it("offers no people controls in a personal space", async () => {
    await renderAt(`/s/${DEMO_SPACE_IDS.design}`);

    await screen.findByRole("heading", { level: 1, name: "Design" });
    expect(screen.queryByRole("button", { name: "People" })).toBeNull();
    expect(screen.queryByText(/Added by/)).not.toBeInTheDocument();
  });
});
