import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EMBED_FRAME_ORIGINS } from "@/features/items/embed";
import { testItem } from "@/features/items/test-item";
import { OpenItem } from "./OpenItem";

function renderOpen(item: ReturnType<typeof testItem>) {
  return render(
    <OpenItem
      item={item}
      spaceName="Animals"
      onBack={vi.fn()}
      onFinish={vi.fn()}
      onSaveStop={vi.fn()}
      onAddToNote={vi.fn()}
      onRelease={vi.fn()}
      onDone={vi.fn()}
    />,
  );
}

const SANDBOX = ["allow-presentation", "allow-same-origin", "allow-scripts"];

// A real-shaped public link for each way a provider's content is shared.
const SAMPLES = [
  [
    "YouTube watch",
    "YouTube",
    "video",
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
  ],
  [
    "youtu.be",
    "YouTube",
    "video",
    "https://youtu.be/dQw4w9WgXcQ?si=abc",
    "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
  ],
  [
    "YouTube short",
    "YouTube",
    "video",
    "https://www.youtube.com/shorts/dQw4w9WgXcQ",
    "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
  ],
  [
    "YouTube live",
    "YouTube",
    "video",
    "https://www.youtube.com/live/dQw4w9WgXcQ",
    "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
  ],
  [
    "YouTube Music",
    "YouTube",
    "video",
    "https://music.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
  ],
  [
    "YouTube with a start time",
    "YouTube",
    "video",
    "https://youtu.be/dQw4w9WgXcQ?t=1m30s",
    "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=90",
  ],
  [
    "TikTok video",
    "TikTok",
    "video",
    "https://www.tiktok.com/@scout2015/video/6718335390845095173",
    "https://www.tiktok.com/player/v1/6718335390845095173",
  ],
  [
    "Spotify episode",
    "Spotify",
    "audio",
    "https://open.spotify.com/episode/512ojhOuo1ktJprKbVcKyQ",
    "https://open.spotify.com/embed/episode/512ojhOuo1ktJprKbVcKyQ",
  ],
  [
    "Spotify show",
    "Spotify",
    "audio",
    "https://open.spotify.com/show/4rOoJ6Egrf8K2IrywzwOMk",
    "https://open.spotify.com/embed/show/4rOoJ6Egrf8K2IrywzwOMk",
  ],
] as const;

describe("OpenItem plays each provider's sample link", () => {
  it.each(SAMPLES)("%s", async (_, provider, kind, url, expectedSrc) => {
    const { container } = renderOpen(
      testItem("s", { kind, title: "A sample", source: provider, url }),
    );
    expect(container.querySelector("iframe")).toBeNull();

    await userEvent.click(
      screen.getByRole("button", {
        name: new RegExp(`play here through ${provider}`, "i"),
      }),
    );

    const frame = screen.getByTitle(`A sample (${provider} player)`);
    expect(frame).toHaveAttribute("src", expectedSrc);
    // The frame loads from an origin the CSP lists, and nowhere else.
    expect(EMBED_FRAME_ORIGINS).toContain(new URL(expectedSrc).origin);
    expect((frame.getAttribute("sandbox") ?? "").split(" ").sort()).toEqual(
      SANDBOX,
    );
    expect(container.querySelectorAll("iframe")).toHaveLength(1);
  });
});

// Links that must never become a frame, whatever the provider's host or the item's kind.
const NEVER_A_FRAME = [
  ["an unlisted host", "https://example.com/watch?v=dQw4w9WgXcQ"],
  ["evilyoutube.com", "https://evilyoutube.com/watch?v=dQw4w9WgXcQ"],
  [
    "youtube.com.evil.test",
    "https://youtube.com.evil.test/watch?v=dQw4w9WgXcQ",
  ],
  ["a YouTube id that is too short", "https://www.youtube.com/watch?v=short"],
  [
    "a YouTube channel",
    "https://www.youtube.com/channel/UCuAXFkgsw1L7xaCfnd5JJOw",
  ],
  ["a TikTok short link", "https://vm.tiktok.com/ZMabc123/"],
  ["a TikTok id that is not a number", "https://www.tiktok.com/@a/video/abc"],
  ["a Spotify track", "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"],
  [
    "a Spotify playlist",
    "https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M",
  ],
  ["an Instagram reel", "https://www.instagram.com/reel/CzAbCdEfGhI/"],
  ["a Vimeo video", "https://vimeo.com/76979871"],
  // ItemSchema can't produce items with these two schemes any more, but testItem
  // skips the schema, so these rows check the card's own defence: no frame, and
  // a link card instead.
  ["a javascript: link", "javascript:alert(1)"],
  ["an ftp link", "ftp://www.youtube.com/watch?v=dQw4w9WgXcQ"],
] as const;

describe("OpenItem falls back to a link card", () => {
  it.each(NEVER_A_FRAME)("for %s", (_, url) => {
    const { container } = renderOpen(
      testItem("f", {
        kind: "video",
        title: "A clip",
        source: "Elsewhere",
        url,
      }),
    );

    expect(container.querySelector("iframe")).toBeNull();
    expect(
      screen.queryByRole("button", { name: /play here/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "A clip" })).toBeVisible();
    expect(
      screen.getByRole("link", { name: /open on elsewhere/i }),
    ).toHaveAttribute("rel", "noopener noreferrer");
  });
});

describe("OpenItem on a gone item", () => {
  // Even a link that would embed shows the notice and loads no frame.
  it.each(SAMPLES)("loads no frame for a gone %s", (_, provider, kind, url) => {
    const { container } = renderOpen(
      testItem("g", {
        kind,
        title: "A sample",
        source: provider,
        url,
        goneAt: "2026-12-10T08:00:00.000Z",
      }),
    );

    expect(screen.getByText(/no longer has this/i)).toBeVisible();
    expect(container.querySelector("iframe")).toBeNull();
    expect(
      screen.queryByRole("button", { name: /play here/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Release" })).toBeVisible();
  });
});

// The player is the way in, so the big link out beside it is gone (#188). A quiet link stays
// under the title: a video whose owner blocks embedding has no other way to be opened.
describe("OpenItem with a player keeps one quiet link out", () => {
  it.each(SAMPLES)(
    "for %s, before and after Play",
    async (_, provider, kind, url) => {
      renderOpen(
        testItem("p", { kind, title: "A sample", source: provider, url }),
      );
      const before = screen.getAllByRole("link", { name: /open on/i });
      expect(before).toHaveLength(1);
      expect(before[0]).toHaveAccessibleName(
        `Open on ${provider} (opens in a new tab)`,
      );
      expect(before[0]).toHaveAttribute("href", url);
      expect(before[0]).toHaveAttribute("rel", "noopener noreferrer");

      await userEvent.click(
        screen.getByRole("button", {
          name: new RegExp(`play here through ${provider}`, "i"),
        }),
      );

      expect(screen.getByTitle(`A sample (${provider} player)`)).toBeVisible();
      expect(screen.getAllByRole("link", { name: /open on/i })).toHaveLength(1);
    },
  );
});

// Saves through the Shortcut or bookmarklet carry no kind, so a YouTube link is stored as an
// article. It reads as a link card: one link out, and no player beside it.
describe("OpenItem on an article with an embeddable link", () => {
  it("shows one link out and no player", () => {
    const { container } = renderOpen(
      testItem("a", {
        kind: "article",
        title: "A saved video",
        source: "YouTube",
        url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      }),
    );
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(
      screen.getByRole("link", { name: /read on the source/i }),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: /play here/i })).toBeNull();
    expect(container.querySelector("iframe")).toBeNull();
  });
});
