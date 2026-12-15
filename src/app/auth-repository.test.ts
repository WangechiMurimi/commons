// @vitest-environment node
import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAppAuthRepository } from "./auth-repository";

const ORIGIN = "https://commons.test";

// A real client whose auth methods are replaced per test; any request that
// slips through fails loudly.
function fakeClient(): SupabaseClient {
  return createClient("http://supabase.test", "test-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: () => Promise.reject(new Error("unexpected request")),
    },
  });
}

describe("createAppAuthRepository", () => {
  it("leaves the choice to AppProviders when Supabase isn't configured", () => {
    expect(createAppAuthRepository(null, ORIGIN)).toBeUndefined();
  });

  it("sends password-reset links to /reset-password", async () => {
    const client = fakeClient();
    const reset = vi
      .spyOn(client.auth, "resetPasswordForEmail")
      .mockResolvedValue({ data: {}, error: null });
    await createAppAuthRepository(client, ORIGIN)?.requestPasswordReset(
      "reader@commons.test",
    );
    expect(reset).toHaveBeenCalledWith("reader@commons.test", {
      redirectTo: `${ORIGIN}/reset-password`,
    });
  });

  it("brings Google sign-in back to the app", async () => {
    const client = fakeClient();
    const oauth = vi.spyOn(client.auth, "signInWithOAuth").mockResolvedValue({
      data: { provider: "google", url: "https://accounts.google.test" },
      error: null,
    });
    // Never settles: the browser would be leaving for Google.
    void createAppAuthRepository(client, ORIGIN)?.signInWithGoogle();
    await vi.waitFor(() =>
      expect(oauth).toHaveBeenCalledWith({
        provider: "google",
        options: { redirectTo: `${ORIGIN}/` },
      }),
    );
  });

  it("brings Google sign-in back to the page the user came from", async () => {
    const client = fakeClient();
    const oauth = vi.spyOn(client.auth, "signInWithOAuth").mockResolvedValue({
      data: { provider: "google", url: "https://accounts.google.test" },
      error: null,
    });
    void createAppAuthRepository(client, ORIGIN)?.signInWithGoogle("/settings");
    await vi.waitFor(() =>
      expect(oauth).toHaveBeenCalledWith({
        provider: "google",
        options: { redirectTo: `${ORIGIN}/settings` },
      }),
    );
  });
});
