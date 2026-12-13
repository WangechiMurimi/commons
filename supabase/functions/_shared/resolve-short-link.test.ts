import { describe, expect, it, vi } from "vitest";
import { resolveShortLink } from "./resolve-short-link.ts";

function redirect(location: string, status = 301): Response {
  return new Response(null, { status, headers: { location } });
}

describe("resolveShortLink", () => {
  it("returns links from other hosts without fetching them", async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(
      resolveShortLink("https://example.com/a", fetcher),
    ).resolves.toBe("https://example.com/a");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("follows a shortener's redirect without fetching the destination", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(redirect("https://example.com/article"));
    await expect(resolveShortLink("https://bit.ly/abc", fetcher)).resolves.toBe(
      "https://example.com/article",
    );
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith(
      "https://bit.ly/abc",
      expect.objectContaining({ method: "HEAD", redirect: "manual" }),
    );
  });

  it("follows chains of shorteners", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(redirect("https://t.co/xyz"))
      .mockResolvedValueOnce(redirect("https://example.com/end", 302));
    await expect(resolveShortLink("https://bit.ly/abc", fetcher)).resolves.toBe(
      "https://example.com/end",
    );
  });

  it("resolves relative redirects against the shortener", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(redirect("/final"))
      .mockResolvedValueOnce(redirect("https://example.com/b"));
    await expect(resolveShortLink("https://bit.ly/abc", fetcher)).resolves.toBe(
      "https://example.com/b",
    );
  });

  it("releases the refused HEAD response before retrying with GET", async () => {
    const refused = new Response("Method Not Allowed", { status: 405 });
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(refused)
      .mockResolvedValueOnce(redirect("https://example.com/c"));
    await resolveShortLink("https://vm.tiktok.com/abc", fetcher);
    expect(refused.bodyUsed || refused.body?.locked).toBe(true);
  });

  it("retries with GET when a shortener refuses HEAD", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 405 }))
      .mockResolvedValueOnce(redirect("https://example.com/c"));
    await expect(
      resolveShortLink("https://vm.tiktok.com/abc", fetcher),
    ).resolves.toBe("https://example.com/c");
    expect(fetcher).toHaveBeenLastCalledWith(
      "https://vm.tiktok.com/abc",
      expect.objectContaining({ method: "GET", redirect: "manual" }),
    );
  });

  it("stops after five hops", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockImplementation(async () => redirect("https://bit.ly/loop"));
    await expect(
      resolveShortLink("https://bit.ly/loop", fetcher),
    ).resolves.toBe("https://bit.ly/loop");
    expect(fetcher).toHaveBeenCalledTimes(5);
  });

  it("keeps the last good link when a redirect points at a non-web URL", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(redirect("javascript:alert(1)"));
    await expect(resolveShortLink("https://bit.ly/abc", fetcher)).resolves.toBe(
      "https://bit.ly/abc",
    );
  });

  it("keeps the original link when the shortener fails", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError("network down"));
    await expect(resolveShortLink("https://bit.ly/abc", fetcher)).resolves.toBe(
      "https://bit.ly/abc",
    );
  });

  it("keeps the link when the shortener answers without a redirect", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("ok", { status: 200 }));
    await expect(resolveShortLink("https://bit.ly/abc", fetcher)).resolves.toBe(
      "https://bit.ly/abc",
    );
  });

  it("passes a timeout signal to every request", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(redirect("https://example.com/a"));
    await resolveShortLink("https://bit.ly/abc", fetcher);
    expect(fetcher.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
  });
});
