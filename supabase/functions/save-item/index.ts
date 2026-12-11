// POST /functions/v1/save-item: save a link to a space (CAP-2 to CAP-4,
// ADR 0014). Supabase verifies the caller's JWT before this runs; the client
// forwards it, so save_item runs as that user and RLS still applies.
import { createClient } from "@supabase/supabase-js";
import { handleSaveItem } from "./handler.ts";

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";

Deno.serve((req) =>
  handleSaveItem(req, {
    callSaveItem: (authorization, params) =>
      createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: authorization } },
        auth: { persistSession: false },
      }).rpc("save_item", params),
  }),
);
