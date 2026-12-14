import { z } from "zod";
import { LinkSchema } from "./link-preview";

/**
 * What arrives at /save from the manifest's share_target, the bookmarklet or a
 * typed link. Every value is untrusted and may be missing.
 */
export const ShareParamsSchema = z.object({
  url: z.string().optional(),
  text: z.string().optional(),
  title: z.string().optional(),
});

const LINK_IN_TEXT = /https?:\/\/[^\s<>"]+/gi;
const TRAILING_PUNCTUATION = /[.,;:!?)\]}'"]+$/;

function asLink(value: string | undefined): string | null {
  const parsed = LinkSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

// Android apps often share "Look at this https://…" in text and leave url empty.
function firstLinkIn(text: string | undefined): string | null {
  for (const match of text?.matchAll(LINK_IN_TEXT) ?? []) {
    const link = asLink(match[0].replace(TRAILING_PUNCTUATION, ""));
    if (link) return link;
  }
  return null;
}

/** The link to prefill the save sheet with, or "" when there is none. */
export function linkFromShareParams(params: URLSearchParams): string {
  const parsed = ShareParamsSchema.safeParse({
    url: params.get("url") ?? undefined,
    text: params.get("text") ?? undefined,
    title: params.get("title") ?? undefined,
  });
  if (!parsed.success) return "";
  return asLink(parsed.data.url) ?? firstLinkIn(parsed.data.text) ?? "";
}
