import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DEMO_SPACE_IDS } from "@/app/demo-data";
import { renderAt } from "@/test/render-app";

const panel = () => screen.getByRole("complementary", { name: "My spaces" });

describe("MySpacesPanel", () => {
  it("lists personal and shared spaces with their item counts", async () => {
    await renderAt(`/s/${DEMO_SPACE_IDS.design}`);
    const personal = await within(panel()).findByRole("region", {
      name: "Personal",
    });
    const design = within(personal).getByRole("link", { name: /Design/ });
    expect(design).toHaveTextContent("13");
    expect(design).toHaveAttribute("aria-current", "page");
    expect(
      within(panel()).getByRole("region", { name: "Shared" }),
    ).toHaveTextContent("Our travels");
  });

  it("filters spaces by search and says when nothing matches", async () => {
    const user = userEvent.setup();
    await renderAt(`/s/${DEMO_SPACE_IDS.design}`);
    const search = within(panel()).getByRole("searchbox", {
      name: "Search spaces",
    });
    await user.type(search, "joy");
    expect(
      within(panel()).getByRole("link", { name: /Little joys/ }),
    ).toBeInTheDocument();
    expect(
      within(panel()).queryByRole("link", { name: /Design/ }),
    ).not.toBeInTheDocument();
    await user.type(search, "zzz");
    expect(within(panel()).getByText("No spaces match.")).toBeInTheDocument();
  });

  it("shows the Let go count and personal capacity", async () => {
    await renderAt(`/s/${DEMO_SPACE_IDS.design}`);
    expect(
      await within(panel()).findByText("Personal capacity · 23 / 30"),
    ).toBeInTheDocument();
    expect(
      within(panel()).getByRole("link", { name: /Let go/ }),
    ).toHaveTextContent("0");
    const capacity = within(panel()).getByRole("progressbar", {
      name: "Personal capacity",
    });
    expect(capacity).toHaveAttribute("aria-valuenow", "23");
    expect(capacity).toHaveAttribute("aria-valuemax", "30");
  });
});
