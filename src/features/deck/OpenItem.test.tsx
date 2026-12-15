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
      onRelease={vi.fn()}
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

  it("moves focus into the player when Play removes the button", async () => {
    renderOpen({ item: YOUTUBE });
    await userEvent.click(
      screen.getByRole("button", { name: /play here through youtube/i }),
    );
    expect(screen.getByTitle("Otters at play (YouTube player)")).toHaveFocus();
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

  it("plays a TikTok in a portrait frame, a Spotify episode in a short one", async () => {
    const tiktok = testItem("tk", {
      kind: "video",
      title: "Paper prototyping",
      source: "TikTok",
      url: "https://www.tiktok.com/@scout2015/video/6718335390845095173",
    });
    const view = renderOpen({ item: tiktok });
    await userEvent.click(
      screen.getByRole("button", { name: /play here through tiktok/i }),
    );
    const frame = screen.getByTitle("Paper prototyping (TikTok player)");
    expect(frame).toHaveAttribute(
      "src",
      "https://www.tiktok.com/player/v1/6718335390845095173",
    );
    expect(frame).toHaveClass("aspect-9/16");
    view.unmount();

    renderOpen({
      item: testItem("sp", {
        kind: "audio",
        title: "Calm technology",
        source: "Podcast",
        url: "https://open.spotify.com/episode/512ojhOuo1ktJprKbVcKyQ",
      }),
    });
    await userEvent.click(
      screen.getByRole("button", { name: /play here through spotify/i }),
    );
    expect(screen.getByTitle("Calm technology (Spotify player)")).toHaveClass(
      "h-38",
    );
  });

  it("shows a link card when no embed applies, without the item note (ADR 0019)", () => {
    const item = testItem("tt", {
      kind: "video",
      title: "A clip",
      source: "TikTok",
      url: "https://vm.tiktok.com/ZMabc123/",
      note: "For the garden idea",
    });
    const { container } = renderOpen({ item });

    expect(container.querySelector("iframe")).toBeNull();
    expect(
      screen.queryByRole("button", { name: /play here/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "A clip" })).toBeVisible();
    expect(screen.getByText("TikTok")).toBeVisible();
    expect(screen.queryByText("For the garden idea")).not.toBeInTheDocument();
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

describe("OpenItem gone state", () => {
  const gone = testItem("gone", {
    kind: "video",
    title: "Otters at play",
    source: "YouTube",
    url: "https://youtu.be/dQw4w9WgXcQ",
    goneAt: "2026-12-10T08:00:00.000Z",
  });

  it("offers no player and releases in one tap", async () => {
    const onRelease = vi.fn();
    const { container } = renderOpen({ item: gone, onRelease });

    expect(screen.getByText(/gone from the source/i)).toBeVisible();
    expect(container.querySelector("iframe")).toBeNull();
    expect(
      screen.queryByRole("button", { name: /play here/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Finished" }),
    ).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Release" }));
    expect(onRelease).toHaveBeenCalledTimes(1);
  });

  it("keeps Release off an item that is still there", () => {
    renderOpen({ item: YOUTUBE });
    expect(
      screen.queryByRole("button", { name: "Release" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Finished" })).toBeVisible();
  });
});
