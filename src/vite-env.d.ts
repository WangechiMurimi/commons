/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  // Test-only: opt into the capture contract suite against local Supabase.
  // Unprefixed, so Vite never puts them in the app bundle.
  readonly SUPABASE_TEST_URL?: string;
  readonly SUPABASE_TEST_ANON_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
