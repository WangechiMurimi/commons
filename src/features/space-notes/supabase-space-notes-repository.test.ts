import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ZodError } from "zod";
import { describeSpaceNotesRepositoryContract } from "./space-notes-repository.contract";
import { SpaceNoteConflictError } from "./space-notes-repository";
import { createSupabaseSpaceNotesRepository } from "./supabase-space-notes-repository";

const SPACE_ID = "5eed0000-0000-0000-0001-000000000001";

type Reply = () => Response;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** A space_notes row as PostgREST returns it. */
function row(extra: Record<string, unknown> = {}) {
  return {
    space_id: SPACE_ID,
    body: "Saved text",
    version: 3,
    updated_at: "2026-12-15T10:00:00.123456+00:00",
    ...extra,
  };
}

function repositoryAnswering(replies: Reply[]) {
  const queue = [...replies];
  const fetch = vi.fn<typeof globalThis.fetch>(async () => {
    const next = queue.shift();
    if (!next) throw new Error("no reply queued");
    return next();
  });
  const client = createClient("http://supabase.test", "test-key", {
    auth: { persistSession: false },
    global: { fetch },
  });
  return { repository: createSupabaseSpaceNotesRepository(client), fetch };
}

const requestOf = (fetch: ReturnType<typeof vi.fn>, call = 0) => {
  const args = fetch.mock.calls[call];
  if (!args) throw new Error(`no request ${call}`);
  const [input, init] = args as [RequestInfo | URL, RequestInit | undefined];
  return {
    url: decodeURIComponent(String(input)),
    method: init?.method,
    body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
  };
};

describe("createSupabaseSpaceNotesRepository", () => {
  it("reads a note and maps its row", async () => {
    const { repository, fetch } = repositoryAnswering([() => json([row()])]);
    await expect(repository.get(SPACE_ID)).resolves.toEqual({
      spaceId: SPACE_ID,
      body: "Saved text",
      version: 3,
      updatedAt: "2026-12-15T10:00:00.123Z",
    });
    expect(requestOf(fetch).url).toContain(`space_id=eq.${SPACE_ID}`);
  });

  it("gives null for a space the caller can't read", async () => {
    const { repository } = repositoryAnswering([() => json([])]);
    await expect(repository.get(SPACE_ID)).resolves.toBeNull();
  });

  it("saves only over the version the text was based on, raising it by one", async () => {
    const { repository, fetch } = repositoryAnswering([
      () => json([row({ body: "New text", version: 4 })]),
    ]);
    await expect(
      repository.save(SPACE_ID, "New text", 3),
    ).resolves.toMatchObject({ body: "New text", version: 4 });
    const request = requestOf(fetch);
    expect(request.method).toBe("PATCH");
    expect(request.url).toContain(`space_id=eq.${SPACE_ID}`);
    expect(request.url).toContain("version=eq.3");
    expect(request.body).toEqual({ body: "New text", version: 4 });
  });

  it("reports a conflict when the note has moved on, without writing again", async () => {
    const { repository, fetch } = repositoryAnswering([
      () => json([]),
      () => json([row({ version: 5 })]),
    ]);
    await expect(repository.save(SPACE_ID, "Stale", 3)).rejects.toBeInstanceOf(
      SpaceNoteConflictError,
    );
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(requestOf(fetch, 1).method).toBe("GET");
  });

  it("reports the version trigger's refusal as a conflict", async () => {
    const { repository } = repositoryAnswering([
      () =>
        json(
          {
            code: "40001",
            message: "space note changed",
            details: null,
            hint: null,
          },
          409,
        ),
    ]);
    await expect(repository.save(SPACE_ID, "Stale", 3)).rejects.toBeInstanceOf(
      SpaceNoteConflictError,
    );
  });

  it("doesn't call it a conflict when the space can't be read at all", async () => {
    const { repository } = repositoryAnswering([
      () => json([]),
      () => json([]),
    ]);
    const failure = repository.save(SPACE_ID, "Text", 3);
    await expect(failure).rejects.toThrow("Space note not found");
    await expect(failure).rejects.not.toBeInstanceOf(SpaceNoteConflictError);
  });

  it("checks the body before sending it", async () => {
    const { repository, fetch } = repositoryAnswering([]);
    await expect(
      repository.save(SPACE_ID, "a".repeat(100_001), 3),
    ).rejects.toBeInstanceOf(ZodError);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("appends a formatted entry through append_space_note", async () => {
    const { repository, fetch } = repositoryAnswering([
      () => json(row({ version: 4 })),
    ]);
    await repository.append(SPACE_ID, {
      text: "  Why it matters ",
      title: "Otters",
      url: "https://example.com/otters",
      author: "Alice",
    });
    const request = requestOf(fetch);
    expect(request.url).toContain("/rest/v1/rpc/append_space_note");
    expect(request.body).toEqual({
      target_space_id: SPACE_ID,
      entry:
        'From "Otters" · https://example.com/otters · Alice\nWhy it matters',
    });
  });

  it("reports a note that the entry would take past its limit as the in-memory one does", async () => {
    const { repository } = repositoryAnswering([
      () =>
        json(
          {
            code: "23514",
            message: "new row violates check constraint",
            details: null,
            hint: null,
          },
          400,
        ),
    ]);
    const failure = repository.append(SPACE_ID, {
      text: "One more",
      title: "T",
      url: "https://example.com/t",
    });
    await expect(failure).rejects.toBeInstanceOf(ZodError);
    await expect(failure).rejects.toThrow(/100,000 characters/);
  });

  it("refuses a blank entry without calling the database", async () => {
    const { repository, fetch } = repositoryAnswering([]);
    await expect(
      repository.append(SPACE_ID, {
        text: " ",
        title: "T",
        url: "https://example.com/t",
      }),
    ).rejects.toBeInstanceOf(ZodError);
    expect(fetch).not.toHaveBeenCalled();
  });
});

// Runs against local Supabase as the seeded user alice, in two spaces made for each test and
// moved to Let go after it (delete_space only marks them deleted). Opt in with
// SUPABASE_TEST_URL and SUPABASE_TEST_ANON_KEY.
const testUrl = import.meta.env.SUPABASE_TEST_URL;
const testKey = import.meta.env.SUPABASE_TEST_ANON_KEY;

async function signInAsAlice(): Promise<SupabaseClient> {
  const client = createClient(testUrl ?? "", testKey ?? "", {
    auth: { persistSession: false },
  });
  const { error } = await client.auth.signInWithPassword({
    email: "alice@example.com",
    password: "password123",
  });
  if (error) throw new Error("Could not sign in as the seeded user");
  return client;
}

async function createSpace(client: SupabaseClient, name: string) {
  const { data, error } = await client
    .rpc("create_space", { space_name: name, space_kind: "personal" })
    .single<{ id: string }>();
  if (error) throw new Error(`Could not create a test space (${error.code})`);
  return data.id;
}

describe.skipIf(!testUrl || !testKey)("against local Supabase", () => {
  describeSpaceNotesRepositoryContract("supabase", async () => {
    const client = await signInAsAlice();
    const spaceA = await createSpace(client, "Notes contract A");
    const spaceB = await createSpace(client, "Notes contract B");
    return {
      repository: createSupabaseSpaceNotesRepository(client),
      spaceA,
      spaceB,
      async cleanup() {
        for (const id of [spaceA, spaceB]) {
          await client.rpc("delete_space", { target_space_id: id });
        }
      },
    };
  });
});
