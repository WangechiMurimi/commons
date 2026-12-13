import { describe, expect, it, vi } from "vitest";
import { handleSaveItem } from "./handler.ts";
import type { SaveItemDeps } from "./handler.ts";

const SPACE_ID = "a0000000-0000-0000-0000-000000000001";
const ITEM_ID = "c0000000-0000-0000-0000-000000000001";
const EXPIRES_AT = "2027-03-11T12:00:00+00:00";

function request(
  body: unknown,
  init: { method?: string; authorization?: string | null } = {},
): Request {
  const headers = new Headers({ "content-type": "application/json" });
  if (init.authorization !== null) {
    headers.set("authorization", init.authorization ?? "Bearer user-jwt");
  }
  return new Request("http://localhost/functions/v1/save-item", {
    method: init.method ?? "POST",
    headers,
    body:
      init.method === "OPTIONS" || init.method === "GET"
        ? undefined
        : typeof body === "string"
          ? body
          : JSON.stringify(body),
  });
}

function deps(
  result: Awaited<ReturnType<SaveItemDeps["callSaveItem"]>> = {
    data: [{ item_id: ITEM_ID, outcome: "saved", expires_at: EXPIRES_AT }],
    error: null,
  },
  fetcher: typeof fetch = vi.fn<typeof fetch>(),
) {
  return {
    callSaveItem: vi
      .fn<SaveItemDeps["callSaveItem"]>()
      .mockResolvedValue(result),
    fetcher,
  };
}

describe("handleSaveItem", () => {
  it("answers CORS preflight", async () => {
    const response = await handleSaveItem(
      request(null, { method: "OPTIONS" }),
      deps(),
    );
    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-headers")).toContain(
      "authorization",
    );
  });

  it("rejects methods other than POST", async () => {
    const response = await handleSaveItem(
      request(null, { method: "GET" }),
      deps(),
    );
    expect(response.status).toBe(405);
  });

  it("rejects requests without a signed-in user", async () => {
    const d = deps();
    const response = await handleSaveItem(
      request(
        { spaceId: SPACE_ID, url: "https://e.com" },
        { authorization: null },
      ),
      d,
    );
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: "unauthorized" });
    expect(d.callSaveItem).not.toHaveBeenCalled();
  });

  it("rejects a body that isn't JSON", async () => {
    const response = await handleSaveItem(request("not json"), deps());
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: "invalid_request" });
  });

  it("rejects invalid input with the schema's message", async () => {
    const response = await handleSaveItem(
      request({ spaceId: SPACE_ID, url: " " }),
      deps(),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "invalid_request",
      message: "Enter a link",
    });
  });

  it("rejects links that aren't web links", async () => {
    const response = await handleSaveItem(
      request({ spaceId: SPACE_ID, url: "javascript:alert(1)" }),
      deps(),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      message: "Only web links (http or https) can be saved",
    });
  });

  it("saves the cleaned link with its dedupe key, source and note", async () => {
    const d = deps();
    const response = await handleSaveItem(
      request({
        spaceId: SPACE_ID,
        url: "https://www.youtube.com/watch?v=abc&si=x&utm_source=ig",
        note: " Watch later ",
      }),
      d,
    );
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      itemId: ITEM_ID,
      outcome: "saved",
      expiresAt: EXPIRES_AT,
    });
    expect(d.callSaveItem).toHaveBeenCalledWith("Bearer user-jwt", {
      target_space_id: SPACE_ID,
      item_url: "https://www.youtube.com/watch?v=abc",
      item_normalized_url: "https://youtube.com/watch?v=abc",
      item_source: "youtube.com",
      item_note: "Watch later",
    });
  });

  it("resolves short links before saving", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(null, {
        status: 301,
        headers: { location: "https://example.com/story?utm_medium=x" },
      }),
    );
    const d = deps(undefined, fetcher);
    await handleSaveItem(
      request({ spaceId: SPACE_ID, url: "https://bit.ly/abc" }),
      d,
    );
    expect(d.callSaveItem).toHaveBeenCalledWith(
      "Bearer user-jwt",
      expect.objectContaining({
        item_url: "https://example.com/story",
        item_normalized_url: "https://example.com/story",
        item_source: "example.com",
        item_note: null,
      }),
    );
  });

  it("keeps the short link when its destination can't be saved", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(null, {
        status: 301,
        headers: { location: `https://example.com/${"a".repeat(2100)}` },
      }),
    );
    const d = deps(undefined, fetcher);
    const response = await handleSaveItem(
      request({ spaceId: SPACE_ID, url: "https://bit.ly/abc" }),
      d,
    );
    expect(response.status).toBe(201);
    expect(d.callSaveItem).toHaveBeenCalledWith(
      "Bearer user-jwt",
      expect.objectContaining({
        item_url: "https://bit.ly/abc",
        item_source: "bit.ly",
      }),
    );
  });

  it("accepts the Bearer scheme in any case (RFC 9110)", async () => {
    const d = deps();
    const response = await handleSaveItem(
      request(
        { spaceId: SPACE_ID, url: "https://e.com/a" },
        { authorization: "bearer   user-jwt" },
      ),
      d,
    );
    expect(response.status).toBe(201);
    expect(d.callSaveItem).toHaveBeenCalledWith(
      "Bearer user-jwt",
      expect.anything(),
    );
  });

  it.each([
    ["already_saved", 200],
    ["revisited", 201],
  ])("answers %s with %i", async (outcome, status) => {
    const response = await handleSaveItem(
      request({ spaceId: SPACE_ID, url: "https://e.com/a" }),
      deps({
        data: [{ item_id: ITEM_ID, outcome, expires_at: EXPIRES_AT }],
        error: null,
      }),
    );
    expect(response.status).toBe(status);
    expect(await response.json()).toMatchObject({ outcome });
  });

  it.each([
    ["space full", "P0001", 409, "space_full"],
    ["space not found", "P0001", 404, "space_not_found"],
    ["permission denied for function save_item", "42501", 401, "unauthorized"],
    ["connection reset", "08006", 500, "server_error"],
  ])(
    "maps the database error %s to %i",
    async (message, code, status, error) => {
      const response = await handleSaveItem(
        request({ spaceId: SPACE_ID, url: "https://e.com/a" }),
        deps({ data: null, error: { message, code } }),
      );
      expect(response.status).toBe(status);
      const body = await response.json();
      expect(body.error).toBe(error);
      expect(body.message).not.toContain(message);
    },
  );

  it("treats an unexpected database reply as a server error", async () => {
    const response = await handleSaveItem(
      request({ spaceId: SPACE_ID, url: "https://e.com/a" }),
      deps({ data: [], error: null }),
    );
    expect(response.status).toBe(500);
  });
});
