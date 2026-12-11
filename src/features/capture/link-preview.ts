import { z } from "zod";
import { ITEM_KIND_LABEL } from "@/features/items/item-schema";
import type { ItemKind } from "@/features/items/item-schema";

export const LinkSchema = z.url({ protocol: /^https?$/ });

export interface LinkPreview {
  url: string;
  title: string;
  source: string;
  kind: ItemKind;
  /** "Video", "Audio" and so on, as the canvas prints it after the source. */
  kindLabel: string;
}

const KNOWN_SOURCES: { match: string; source: string; kind: ItemKind }[] = [
  { match: "youtube", source: "YouTube", kind: "video" },
  { match: "youtu.be", source: "YouTube", kind: "video" },
  { match: "instagram", source: "Instagram", kind: "visual" },
  { match: "tiktok", source: "TikTok", kind: "video" },
  { match: "spotify", source: "Podcast", kind: "audio" },
  { match: "podcast", source: "Podcast", kind: "audio" },
];

/** Accepts "example.com/a" as well as a full link, as people paste both. */
export function normaliseUrl(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  const withScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(text)
    ? text
    : `https://${text}`;
  const parsed = LinkSchema.safeParse(withScheme);
  if (parsed.success && new URL(parsed.data).hostname.includes("."))
    return parsed.data;
  return null;
}

function titleFrom(url: URL): string {
  const fromVideoId = url.searchParams.get("v");
  const segment = url.pathname.split("/").findLast((part) => part !== "");
  const raw = fromVideoId ?? segment ?? "";
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    // A malformed escape: show the text as pasted.
  }
  const words = decoded
    .replace(/\.[a-z\d]{2,5}$/i, "")
    .replace(/[-_+]+/g, " ")
    .trim();
  if (!words) return url.hostname.replace(/^www\./, "");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * Guesses what a link is from its address alone; the real title and thumbnail
 * need the server-side fetch that comes with ingestion (ADR 0010).
 */
export function previewFromUrl(input: string): LinkPreview | null {
  const url = normaliseUrl(input);
  if (!url) return null;
  const parsed = new URL(url);
  const lower = url.toLowerCase();
  const known = KNOWN_SOURCES.find((s) => lower.includes(s.match));
  const kind = known?.kind ?? "article";
  return {
    url,
    title: titleFrom(parsed),
    source: known?.source ?? parsed.hostname.replace(/^www\./, ""),
    kind,
    kindLabel: ITEM_KIND_LABEL[kind],
  };
}
