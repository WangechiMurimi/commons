import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { App } from "@/app/App";
import { AppProviders } from "@/app/providers";
import { applyTheme, readStoredTheme } from "@/features/shell/theme";
import "./index.css";

// Before the first render, so pages outside the shell (sign-in) also open in the saved theme.
applyTheme(readStoredTheme());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AppProviders>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </AppProviders>
  </StrictMode>,
);
