import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { App } from "@/app/App";
import { createAppAuthRepository } from "@/app/auth-repository";
import { AppProviders } from "@/app/providers";
import { createAppRepositories } from "@/app/repositories";
import { applyStoredTheme } from "@/features/shell/theme";
import { getSupabase } from "@/lib/supabase";
import "./index.css";

applyStoredTheme();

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
    <AppProviders authRepository={authRepository} {...repositories}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </AppProviders>
  </StrictMode>,
);
