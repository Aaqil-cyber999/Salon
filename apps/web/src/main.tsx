import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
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
    <App />
  </StrictMode>,
);
