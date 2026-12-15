import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { FirstRunChecklist } from "./FirstRunChecklist";

const NONE = { space: false, link: false, deck: false };

function setup(
  props: Partial<React.ComponentProps<typeof FirstRunChecklist>> = {},
) {
  const onSkip = vi.fn();
  render(
    <MemoryRouter>
      <FirstRunChecklist
        steps={NONE}
        firstSpaceId="abc"
        onSkip={onSkip}
        {...props}
      />
    </MemoryRouter>,
  );
  return { onSkip };
}

describe("FirstRunChecklist", () => {
  it("links each step to its action", () => {
    setup();
    expect(
      screen.getByRole("link", { name: "Create your first space" }),
    ).toHaveAttribute("href", "/spaces");
    expect(screen.getByRole("link", { name: "Save a link" })).toHaveAttribute(
      "href",
      "/save",
    );
    expect(screen.getByRole("link", { name: "Try the deck" })).toHaveAttribute(
      "href",
      "/s/abc",
    );
  });

  it("names finished steps as done", () => {
    setup({ steps: { ...NONE, space: true } });
    expect(
      screen.getByRole("link", { name: "Create your first space, done" }),
    ).toBeInTheDocument();
  });

  it.each([
    ["space", "Create your first space, done"],
    ["link", "Save a link, done"],
    ["deck", "Try the deck, done"],
  ] as const)("names the finished %s step as done", (step, name) => {
    setup({ steps: { ...NONE, [step]: true } });
    expect(screen.getByRole("link", { name })).toBeInTheDocument();
  });

  it("names a finished step as done when it is plain text", () => {
    setup({ firstSpaceId: undefined, steps: { ...NONE, deck: true } });
    expect(screen.getByText(", done")).toBeInTheDocument();
  });

  it("describes each link by its hint", () => {
    setup();
    expect(
      screen.getByRole("link", { name: "Save a link" }),
    ).toHaveAccessibleDescription(
      "Paste a link, or use the bookmarklet or share sheet.",
    );
  });

  it("keeps Try the deck as text until there is a space", () => {
    setup({ firstSpaceId: undefined });
    expect(
      screen.queryByRole("link", { name: /Try the deck/ }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Try the deck")).toBeVisible();
  });

  it("calls onSkip", async () => {
    const { onSkip } = setup();
    await userEvent.click(screen.getByRole("button", { name: "Skip for now" }));
    expect(onSkip).toHaveBeenCalledOnce();
  });
});
