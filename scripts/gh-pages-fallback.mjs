import { copyFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

// GitHub Pages has no SPA rewrites: unknown paths fall back to 404.html, so a
// copy of the app shell keeps deep links like /Salon/shop/ceylon-fade working.
const dist = fileURLToPath(new URL("../apps/web/dist/", import.meta.url));

await copyFile(`${dist}index.html`, `${dist}404.html`);
// Stop Jekyll from dropping asset files that start with an underscore.
await writeFile(`${dist}.nojekyll`, "");

console.log("Prepared GitHub Pages fallback: 404.html and .nojekyll written.");
