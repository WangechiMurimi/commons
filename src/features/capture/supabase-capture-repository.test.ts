// @vitest-environment node
import { createClient, FunctionsHttpError } from "@supabase/supabase-js";
import { ZodError } from "zod";
import { SaveItemError } from "./capture-repository";
import { describeCaptureRepositoryContract } from "./capture-repository.contract";
import { createSupabaseCaptureRepository } from "./supabase-capture-repository";
import type { FunctionsInvoker } from "./supabase-capture-repository";

const SPACE_ID = "a0000000-0000-0000-0000-000000000001";
const RESULT = {
  itemId: "c0000000-0000-0000-0000-000000000001",
  outcome: "saved",
  expiresAt: "2027-03-11T12:00:00+00:00",
};

function fakeClient(reply: { data: unknown; error: unknown }) {
  const invoke = vi.fn().mockResolvedValue(reply);
  const client: FunctionsInvoker = { functions: { invoke } };
  return { client, invoke };
}

function httpError(status: number, body: unknown) {
  return new FunctionsHttpError(
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    }),
  );
}

describe("createSupabaseCaptureRepository", () => {
  it("posts the validated request to the save-item function", async () => {
    const { client, invoke } = fakeClient({ data: RESULT, error: null });
    const result = await createSupabaseCaptureRepository(client).saveItem({
      spaceId: SPACE_ID,
      url: " https://example.com/a ",
      note: "  ",
    });
    expect(result).toEqual(RESULT);
    expect(invoke).toHaveBeenCalledWith("save-item", {
      body: { spaceId: SPACE_ID, url: "https://example.com/a" },
    });
  });

  it("validates before calling the function", async () => {
    const { client, invoke } = fakeClient({ data: RESULT, error: null });
    await expect(
      createSupabaseCaptureRepository(client).saveItem({
        spaceId: SPACE_ID,
        url: "",
      }),
    ).rejects.toBeInstanceOf(ZodError);
    expect(invoke).not.toHaveBeenCalled();
  });

  it("turns the function's error body into a SaveItemError", async () => {
    const { client } = fakeClient({
      data: null,
      error: httpError(409, {
        error: "space_full",
        message: "This space is full. Review it to free a slot.",
      }),
    });
    const save = createSupabaseCaptureRepository(client).saveItem({
      spaceId: SPACE_ID,
      url: "https://example.com/a",
    });
    await expect(save).rejects.toBeInstanceOf(SaveItemError);
    await expect(save).rejects.toMatchObject({
      code: "space_full",
      message: "This space is full. Review it to free a slot.",
    });
  });

  it.each([
    ["an unreadable error body", httpError(502, "Bad gateway")],
    ["a network failure", new Error("Failed to send a request")],
  ])("reports %s as a server error", async (_, error) => {
    const { client } = fakeClient({ data: null, error });
    await expect(
      createSupabaseCaptureRepository(client).saveItem({
        spaceId: SPACE_ID,
        url: "https://example.com/a",
      }),
    ).rejects.toMatchObject({ code: "server_error" });
  });

  it("rejects a reply that doesn't match the contract", async () => {
    const { client } = fakeClient({ data: { ok: true }, error: null });
    await expect(
      createSupabaseCaptureRepository(client).saveItem({
        spaceId: SPACE_ID,
        url: "https://example.com/a",
      }),
    ).rejects.toMatchObject({ code: "server_error" });
  });
});

// Runs against local Supabase with the function served, as the seeded user
// alice. Opt in with SUPABASE_TEST_URL and SUPABASE_TEST_ANON_KEY.
const testUrl = import.meta.env.SUPABASE_TEST_URL;
const testKey = import.meta.env.SUPABASE_TEST_ANON_KEY;
const ALICE_ANIMALS = "5eed0000-0000-0000-0001-000000000001";

describe.skipIf(!testUrl || !testKey)("against local Supabase", () => {
  describeCaptureRepositoryContract("supabase", async () => {
    const client = createClient(testUrl ?? "", testKey ?? "", {
      auth: { persistSession: false },
    });
    const { error } = await client.auth.signInWithPassword({
      email: "alice@example.com",
      password: "password123",
    });
    if (error) throw new Error("Could not sign in as the seeded user");
    return {
      repository: createSupabaseCaptureRepository(client),
      spaceId: ALICE_ANIMALS,
    };
  });
});
