import { z } from "zod";
import { MAX_TITLE_LENGTH } from "@/features/items/item-schema";
import { LinkSchema, normaliseUrl } from "./link-preview";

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
// Inside other words, a link without a scheme counts only when it starts with
// "www.", so dotted words such as "Node.js/Express" aren't mistaken for links.
const WWW_LINK_IN_TEXT = /(?<![\w@/.-])www\.[^\s<>"]+/gi;
// A domain with a path is trusted only when it is all that was shared.
const BARE_LINK_ALONE = /^(?:[a-z\d-]+\.)+[a-z]{2,}\/[^\s<>"]*$/i;
const TRAILING_PUNCTUATION = /[.,;:!?'"]+$/;
const BRACKET_PAIRS: Record<string, string> = { ")": "(", "]": "[", "}": "{" };

function count(text: string, char: string) {
  return text.split(char).length - 1;
}

// A closing bracket ends the link only if the link has no opener for it, as in
// Foo_(bar) or a[1].
function trimTrailing(link: string): string {
  let trimmed = link;
  for (;;) {
    const next = trimmed.replace(TRAILING_PUNCTUATION, "");
    const last = next.at(-1) ?? "";
    const opener = BRACKET_PAIRS[last];
    const unmatched =
      opener !== undefined && count(next, last) > count(next, opener);
    const result = unmatched ? next.slice(0, -1) : next;
    if (result === trimmed) return trimmed;
    trimmed = result;
  }
}

function asLink(value: string | undefined): string | null {
  const parsed = LinkSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

// Android apps often share "Look at this https://…" in text and leave url empty.
function firstLinkIn(text: string | undefined): string | null {
  for (const match of text?.matchAll(LINK_IN_TEXT) ?? []) {
    const link = asLink(trimTrailing(match[0]));
    if (link) return link;
  }
  for (const match of text?.matchAll(WWW_LINK_IN_TEXT) ?? []) {
    const link = normaliseUrl(trimTrailing(match[0]));
    if (link) return link;
  }
  const whole = text?.trim() ?? "";
  return BARE_LINK_ALONE.test(whole) ? normaliseUrl(trimTrailing(whole)) : null;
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

function looksLikeLink(text: string): boolean {
  return (
    z.url().safeParse(text).success ||
    /^www\./i.test(text) ||
    BARE_LINK_ALONE.test(text)
  );
}

// Pages and apps often put the link itself in title, which says less than the
// title guessed from the link.
const SharedTitleSchema = z
  .string()
  .transform((title) =>
    title.replace(/\s+/g, " ").trim().slice(0, MAX_TITLE_LENGTH).trim(),
  )
  .pipe(
    z
      .string()
      .min(1)
      .refine((title) => !looksLikeLink(title)),
  );

/** The page title sent with a share or the bookmarklet, or null when it is no use. */
export function titleFromShareParams(params: URLSearchParams): string | null {
  const parsed = SharedTitleSchema.safeParse(params.get("title"));
  return parsed.success ? parsed.data : null;
}
