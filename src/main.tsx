import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { App } from "@/app/App";
import { createAppAuthRepository } from "@/app/auth-repository";
import { AppProviders } from "@/app/providers";
import { applyStoredTheme } from "@/features/shell/theme";
import { getSupabase } from "@/lib/supabase";
import "./index.css";

applyStoredTheme();

const authRepository = createAppAuthRepository(
  getSupabase(),
  window.location.origin,
);

const root = document.getElementById("root");
if (!root) throw new Error('index.html is missing <div id="root">');

createRoot(root).render(
  <StrictMode>
    <AppProviders authRepository={authRepository}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </AppProviders>
  </StrictMode>,
);
