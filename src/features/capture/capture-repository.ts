import { normalizeUrl } from "../../../supabase/functions/_shared/normalize-url.ts";
import {
  SAVE_ITEM_ERROR_MESSAGES,
  SaveItemRequestSchema,
} from "../../../supabase/functions/_shared/save-item-schema.ts";
import type {
  SaveItemErrorCode,
  SaveItemRequest,
  SaveItemResult,
} from "../../../supabase/functions/_shared/save-item-schema.ts";

export type {
  SaveItemErrorCode,
  SaveItemRequest,
  SaveItemResult,
  SaveOutcome,
} from "../../../supabase/functions/_shared/save-item-schema.ts";

/** A save the server refused; `message` is safe to show the user. */
export class SaveItemError extends Error {
  readonly code: SaveItemErrorCode;

  constructor(code: SaveItemErrorCode, message?: string) {
    super(message ?? SAVE_ITEM_ERROR_MESSAGES[code]);
    this.name = "SaveItemError";
    this.code = code;
  }
}

export interface CaptureRepository {
  /**
   * Saves a link to a space for the signed-in user. Validates with
   * SaveItemRequestSchema (throws ZodError); a refused save throws
   * SaveItemError.
   */
  saveItem(input: SaveItemRequest): Promise<SaveItemResult>;
}

export type InMemorySpace = { id: string; kind: "personal" | "shared" };

// Mirrors public.save_item for one user, so the UI and tests can run without
// Supabase. Revisits need Recently Deleted, which arrives with #53.
export function createInMemoryCaptureRepository(
  opts: {
    spaces?: InMemorySpace[];
    personalCapacity?: number;
    sharedCapacity?: number;
    timerMonths?: number;
    now?: () => Date;
  } = {},
): CaptureRepository {
  const spaces = new Map((opts.spaces ?? []).map((s) => [s.id, s]));
  const personalCapacity = opts.personalCapacity ?? 50;
  const sharedCapacity = opts.sharedCapacity ?? 25;
  const timerMonths = opts.timerMonths ?? 3;
  const now = opts.now ?? (() => new Date());
  const items = new Map<string, { spaceId: string; result: SaveItemResult }>();

  const countIn = (kind: InMemorySpace["kind"], spaceId?: string) =>
    [...items.values()].filter(
      (item) =>
        spaces.get(item.spaceId)?.kind === kind &&
        (spaceId === undefined || item.spaceId === spaceId),
    ).length;

  return {
    async saveItem(input) {
      const { spaceId, url } = SaveItemRequestSchema.parse(input);

      // The link first, then the space, as the Edge Function does.
      let normalizedUrl: string;
      try {
        normalizedUrl = normalizeUrl(url).normalizedUrl;
      } catch (error) {
        throw new SaveItemError(
          "invalid_request",
          error instanceof Error ? error.message : undefined,
        );
      }

      const space = spaces.get(spaceId);
      if (!space) throw new SaveItemError("space_not_found");

      const key = `${spaceId} ${normalizedUrl}`;
      const existing = items.get(key);
      if (existing) return { ...existing.result, outcome: "already_saved" };

      const full =
        space.kind === "personal"
          ? countIn("personal") >= personalCapacity
          : countIn("shared", spaceId) >= sharedCapacity;
      if (full) throw new SaveItemError("space_full");

      const expiresAt = new Date(now().getTime());
      expiresAt.setUTCMonth(expiresAt.getUTCMonth() + timerMonths);
      const result: SaveItemResult = {
        itemId: crypto.randomUUID(),
        outcome: "saved",
        expiresAt: expiresAt.toISOString(),
      };
      items.set(key, { spaceId, result });
      return result;
    },
  };
}
