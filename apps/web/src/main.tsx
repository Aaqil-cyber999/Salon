import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { I18nProvider } from "./lib/i18n";
import { initPwaUpdates } from "./lib/pwa-update";
import App from "./App";
import "./styles.css";

/* Register the single service worker before rendering. New deploys wait until
 * the update module can confirm no customer input or write is at risk. */
initPwaUpdates();

const container = document.getElementById("root");
if (!container) throw new Error("Root element not found");

createRoot(container).render(
  <StrictMode>
    <I18nProvider>
      <App />
    </I18nProvider>
  </StrictMode>,
);

/* Retire the static boot splash once React has painted its first screen.
 * Two frames make sure the fallback route (or real content) is visible. */
requestAnimationFrame(() => {
  requestAnimationFrame(() => {
    const splash = document.getElementById("boot-splash");
    if (!splash) return;
    splash.classList.add("bb-boot-hide");
    window.setTimeout(() => splash.remove(), 400);
  });
});
