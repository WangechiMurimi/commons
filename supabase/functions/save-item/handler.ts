// Kept free of Deno APIs so Vitest can run it; index.ts wires it to Deno.serve
// and a Supabase client.
import { z } from "zod";
import { normalizeUrl } from "../_shared/normalize-url.ts";
import { resolveShortLink } from "../_shared/resolve-short-link.ts";
import {
  SAVE_ITEM_ERROR_MESSAGES,
  SaveItemRequestSchema,
  SaveOutcomeSchema,
} from "../_shared/save-item-schema.ts";
import type {
  SaveItemErrorCode,
  SaveItemResult,
} from "../_shared/save-item-schema.ts";

export type SaveItemRpcParams = {
  target_space_id: string;
  item_url: string;
  item_normalized_url: string;
  item_source: string;
  item_note: string | null;
};

export type SaveItemDeps = {
  /** Calls public.save_item as the user the authorization header belongs to. */
  callSaveItem(
    authorization: string,
    params: SaveItemRpcParams,
  ): Promise<{
    data: unknown;
    error: { message: string; code?: string } | null;
  }>;
  fetcher?: typeof fetch;
};

// save_item returns exactly one row.
const RpcRowsSchema = z.tuple([
  z.object({
    item_id: z.guid(),
    outcome: SaveOutcomeSchema,
    expires_at: z.string(),
  }),
]);

// Bearer-token auth with no cookies, so any origin may call it.
const CORS_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers":
    "authorization, x-client-info, apikey, content-type",
};

const STATUS: Record<SaveItemErrorCode, number> = {
  invalid_request: 400,
  unauthorized: 401,
  space_not_found: 404,
  space_full: 409,
  server_error: 500,
};

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "content-type": "application/json" },
  });
}

function fail(error: SaveItemErrorCode, message?: string): Response {
  return json(
    { error, message: message ?? SAVE_ITEM_ERROR_MESSAGES[error] },
    STATUS[error],
  );
}

// Database messages never reach the caller; only the mapped code does.
function errorCodeFor(error: { message: string; code?: string }) {
  if (error.message === "space full") return "space_full";
  if (error.message === "space not found") return "space_not_found";
  if (error.code === "42501") return "unauthorized";
  return "server_error";
}

export async function handleSaveItem(
  req: Request,
  deps: SaveItemDeps,
): Promise<Response> {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== "POST") {
    return json({ error: "method_not_allowed" }, 405);
  }

  // The scheme is case-insensitive (RFC 9110); pass it on in canonical form.
  const token = req.headers
    .get("authorization")
    ?.match(/^bearer\s+(\S+)$/i)?.[1];
  if (!token) return fail("unauthorized");
  const authorization = `Bearer ${token}`;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail("invalid_request");
  }

  const parsed = SaveItemRequestSchema.safeParse(body);
  if (!parsed.success) {
    return fail("invalid_request", parsed.error.issues[0]?.message);
  }

  // Validate before any network request.
  let link;
  try {
    link = normalizeUrl(parsed.data.url);
  } catch (error) {
    return fail(
      "invalid_request",
      error instanceof Error ? error.message : undefined,
    );
  }
  // A destination that can't be saved isn't the user's mistake, so keep the
  // short link they gave instead.
  try {
    link = normalizeUrl(await resolveShortLink(link.url, deps.fetcher));
  } catch {
    // Keep the validated short link.
  }

  const { data, error } = await deps.callSaveItem(authorization, {
    target_space_id: parsed.data.spaceId,
    item_url: link.url,
    item_normalized_url: link.normalizedUrl,
    item_source: link.source,
    item_note: parsed.data.note ?? null,
  });
  if (error) return fail(errorCodeFor(error));

  const rows = RpcRowsSchema.safeParse(data);
  if (!rows.success) return fail("server_error");

  const [row] = rows.data;
  const result: SaveItemResult = {
    itemId: row.item_id,
    outcome: row.outcome,
    expiresAt: row.expires_at,
  };
  return json(result, result.outcome === "already_saved" ? 200 : 201);
}
