import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { testItem } from "@/features/items/test-item";
import { OpenItem } from "./OpenItem";

function renderOpen(props: Partial<ComponentProps<typeof OpenItem>> = {}) {
  return render(
    <OpenItem
      item={testItem("one")}
      spaceName="Animals"
      onBack={vi.fn()}
      onFinish={vi.fn()}
      onSaveStop={vi.fn()}
      onAddToNote={vi.fn()}
      onDone={vi.fn()}
      {...props}
    />,
  );
}

const YOUTUBE = testItem("yt", {
  kind: "video",
  title: "Otters at play",
  source: "YouTube",
  url: "https://youtu.be/dQw4w9WgXcQ",
});

describe("OpenItem embeds", () => {
  it("loads nothing until the player is asked for", async () => {
    const { container } = renderOpen({ item: YOUTUBE });
    expect(container.querySelector("iframe")).toBeNull();

    await userEvent.click(
      screen.getByRole("button", { name: /play here through youtube/i }),
    );

    const frame = screen.getByTitle("Otters at play (YouTube player)");
    expect(frame).toHaveAttribute(
      "src",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    );
  });

  it("sandboxes the player without top navigation, popups or forms", async () => {
    renderOpen({ item: YOUTUBE });
    await userEvent.click(
      screen.getByRole("button", { name: /play here through youtube/i }),
    );

    const frame = screen.getByTitle("Otters at play (YouTube player)");
    const sandbox = (frame.getAttribute("sandbox") ?? "").split(" ").sort();
    expect(sandbox).toEqual([
      "allow-presentation",
      "allow-same-origin",
      "allow-scripts",
    ]);
    expect(frame).toHaveAttribute(
      "allow",
      "autoplay; encrypted-media; fullscreen",
    );
    expect(frame).toHaveAttribute(
      "referrerpolicy",
      "strict-origin-when-cross-origin",
    );
  });

  it("keeps a link out beside the player", async () => {
    renderOpen({ item: YOUTUBE });
    const link = screen.getByRole("link", { name: /open on youtube/i });
    expect(link).toHaveAttribute("href", YOUTUBE.url);
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("shows a link card when no embed applies", () => {
    const item = testItem("tt", {
      kind: "video",
      title: "A clip",
      source: "TikTok",
      url: "https://www.tiktok.com/@a/video/1",
      note: "For the garden idea",
    });
    const { container } = renderOpen({ item });

    expect(container.querySelector("iframe")).toBeNull();
    expect(
      screen.queryByRole("button", { name: /play here/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "A clip" })).toBeVisible();
    expect(screen.getByText("TikTok")).toBeVisible();
    expect(screen.getByText("For the garden idea")).toBeVisible();
    const link = screen.getByRole("link", { name: /open on tiktok/i });
    expect(link).toHaveAttribute("href", item.url);
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("leaves an article as a link out", () => {
    const { container } = renderOpen({
      item: testItem("a", { url: "https://example.com/a", source: "Example" }),
    });
    expect(container.querySelector("iframe")).toBeNull();
    expect(
      screen.getByRole("link", { name: /read on the source/i }),
    ).toHaveAttribute("rel", "noopener noreferrer");
  });
});
