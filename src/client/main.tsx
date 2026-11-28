import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App";
import { NotifyProvider } from "./lib/notify";
import { SessionProvider } from "./lib/session";
import { SettingsProvider } from "./lib/settings";
import "./styles.css";

const el = document.getElementById("root");
if (!el) throw new Error("root missing");

createRoot(el).render(
  <StrictMode>
    <SettingsProvider>
      <NotifyProvider>
        <SessionProvider>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </SessionProvider>
      </NotifyProvider>
    </SettingsProvider>
  </StrictMode>,
);
