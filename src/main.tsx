import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { App } from "@/app/App";
import { createAppAuthRepository } from "@/app/auth-repository";
import { AppProviders } from "@/app/providers";
import { createAppRepositories } from "@/app/repositories";
import { registerServiceWorker } from "@/app/service-worker";
import { applyStoredTheme } from "@/features/shell/theme";
import { getSupabase } from "@/lib/supabase";
import "./index.css";

applyStoredTheme();
registerServiceWorker(import.meta.env.PROD);

const supabase = getSupabase();
const authRepository = createAppAuthRepository(
  supabase,
  window.location.origin,
);
const repositories = createAppRepositories(supabase);

const root = document.getElementById("root");
if (!root) throw new Error('index.html is missing <div id="root">');

createRoot(root).render(
  <StrictMode>
    <AppProviders
      authRepository={authRepository}
      {...repositories}
      // Hidden with Supabase until feeds are stored and refreshed server-side:
      // the repository, the parser (#62) and the refresh job (#64), not the
      // repository alone (#126).
      feedsEnabled={supabase === null}
    >
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </AppProviders>
  </StrictMode>,
);
