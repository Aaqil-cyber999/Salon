import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App";
import "./styles.css";

/* GitHub Pages allows no custom headers, so sw.js can sit in the browser
 * HTTP cache for a while. Poll periodically and on app focus so an installed
 * PWA picks up new deploys instead of serving a stale bundle forever. */
const UPDATE_CHECK_INTERVAL = 30 * 60 * 1000;

if ("serviceWorker" in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);

  registerSW({
    immediate: true,
    onRegisteredSW: (_swUrl, registration) => {
      const check = () => {
        if (document.visibilityState === "visible") void registration?.update();
      };
      window.setInterval(check, UPDATE_CHECK_INTERVAL);
      document.addEventListener("visibilitychange", check);
      window.addEventListener("focus", check);
    },
  });

  /* A freshly activated worker takes control after skipWaiting/clientsClaim.
   * Reload once so the page runs the new bundle. The first install also fires
   * controllerchange, so ignore it when there was no controller to replace. */
  if (hadController) {
    let reloading = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (reloading) return;
      reloading = true;
      window.location.reload();
    });
  }
}

const container = document.getElementById("root");
if (!container) throw new Error("Root element not found");

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
