import { z } from "zod";

export const ITEM_KINDS = ["video", "visual", "audio", "article"] as const;

export const ITEM_KIND_LABEL: Record<(typeof ITEM_KINDS)[number], string> = {
  video: "Video",
  visual: "Visual",
  audio: "Audio",
  article: "Article",
};

/** Matches the items.title check in the database. */
export const MAX_TITLE_LENGTH = 500;

/** An item's title, as saved or renamed; the database trims and checks it too. */
export const TitleSchema = z
  .string()
  .trim()
  .min(1, "Give it a title")
  .max(
    MAX_TITLE_LENGTH,
    `Keep the title to ${MAX_TITLE_LENGTH} characters or fewer`,
  );

export const ItemStatusSchema = z.enum(["waiting", "in-progress", "let-go"]);
export const LetGoReasonSchema = z.enum(["Released", "Finished", "Expired"]);

export const StopSchema = z
  .string()
  .trim()
  .max(500, "Keep it to 500 characters or fewer");

/** Matches the items.url check constraint and the save sheet's LinkSchema. */
export const ItemUrlSchema = z.url({ protocol: /^https?$/ });

export const ItemSchema = z.object({
  // guid, not uuid: seeded and test ids don't carry an RFC version digit.
  id: z.guid(),
  spaceId: z.guid(),
  url: ItemUrlSchema,
  title: TitleSchema,
  source: z.string().trim().min(1),
  kind: z.enum(ITEM_KINDS),
  /** Length or size as the source gives it, such as "12 min" or "9 slides". */
  meta: z.string(),
  /** When the item expires if left unopened (member_item_state.expires_at, ADR 0015). */
  expiresAt: z.iso.datetime(),
  /** When the item went to Let go; it is deleted for good 30 days later (ADR 0015). */
  deletedAt: z.iso.datetime().optional(),
  /**
   * When the source stopped returning the content (items.gone_at, set server-side).
   * Optional so rows and seeds from before gone detection still parse. Mappers
   * normalise with `new Date(x).toISOString()`, as supabase-spaces-repository.ts does.
   */
  goneAt: z.iso.datetime().nullish(),
  /** Who saved it and when (items.added_by, created_at); set in shared spaces (SHR-2). */
  addedBy: z
    // The name can be empty: profiles.display_name defaults to ''.
    // guid, not uuid: seeded user ids don't carry an RFC version digit.
    .object({ userId: z.guid(), name: z.string().trim().max(80) })
    .optional(),
  addedAt: z.iso.datetime({ offset: true }).optional(),
  excerpt: z.string().optional(),
  status: ItemStatusSchema,
  /** Where the user stopped; set while the item is on the in-progress shelf. */
  stop: z.string().optional(),
  letGoReason: LetGoReasonSchema.optional(),
  /** The swap bonus is given once per item. */
  swapBonusUsed: z.boolean(),
  /**
   * The not-finished month is given once per item. Whether it repeats, and whether
   * it stacks with the swap bonus, are open PRD questions (docs/prd.md, Open questions).
   */
  notFinishedBonusUsed: z.boolean(),
  /** Restore days spent on this item after it expired, out of 14 (ADR 0018). */
  restoreDaysUsed: z.int().min(0).max(14),
});

export const NewItemSchema = ItemSchema.pick({
  spaceId: true,
  url: true,
  title: true,
  source: true,
  kind: true,
  meta: true,
});

export type NewItem = z.infer<typeof NewItemSchema>;
export type ItemKind = (typeof ITEM_KINDS)[number];
export type Item = z.infer<typeof ItemSchema>;
export type LetGoReason = z.infer<typeof LetGoReasonSchema>;
