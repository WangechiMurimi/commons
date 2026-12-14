import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { App } from "@/app/App";
import { AppProviders } from "@/app/providers";
import { registerServiceWorker } from "@/app/service-worker";
import { applyStoredTheme } from "@/features/shell/theme";
import "./index.css";

applyStoredTheme();
registerServiceWorker(import.meta.env.PROD);

const root = document.getElementById("root");
if (!root) throw new Error('index.html is missing <div id="root">');

createRoot(root).render(
  <StrictMode>
    <AppProviders>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </AppProviders>
  </StrictMode>,
);
