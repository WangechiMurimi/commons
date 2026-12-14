/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  // Test-only: run the repository contract suites against local Supabase.
  // Unprefixed, so Vite never puts them in the app bundle.
  readonly SUPABASE_TEST_URL?: string;
  readonly SUPABASE_TEST_ANON_KEY?: string;
  // Local Supabase's admin key, for making password-reset links without email.
  readonly SUPABASE_TEST_SERVICE_ROLE_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
