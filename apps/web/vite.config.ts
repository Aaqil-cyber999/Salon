import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// GitHub Pages project sites are served from /<repo>/. The Pages workflow
// sets VITE_BASE=/Salon/; local and Cloudflare builds keep "/".
const base = process.env.VITE_BASE ?? "/";

export default defineConfig({
  base,
  // The single source of truth is the repo-root .env, shared with the API.
  envDir: "../../",
  plugins: [
    react(),
    {
      // index.html references public assets with root-absolute paths, which
      // break under a subpath. Prefix them when VITE_BASE is set.
      name: "base-aware-icon-hrefs",
      transformIndexHtml(html) {
        if (base === "/") return html;
        const prefix = base.replace(/\/+$/, "");
        return html
          .replaceAll('href="/logo-128.png"', `href="${prefix}/logo-128.png"`)
          .replaceAll('src="/logo-128.png"', `src="${prefix}/logo-128.png"`)
          .replaceAll(
            'href="/pwa-192x192.png"',
            `href="${prefix}/pwa-192x192.png"`,
          )
          .replaceAll(
            'href="/apple-touch-icon.png"',
            `href="${prefix}/apple-touch-icon.png"`,
          );
      },
    },
    VitePWA({
      // A new deploy installs and waits. lib/pwa-update.ts activates it and
      // reloads only when no form input or write request would be lost.
      registerType: "prompt",
      includeAssets: ["logo-128.png", "apple-touch-icon.png"],
      manifest: {
        // The name is shown under the launcher icon and on the splash screen:
        // keep it to the brand alone instead of a tagline.
        name: "bookbarber.lk",
        short_name: "bookbarber.lk",
        description: "Simple online booking for Sri Lankan barbershops.",
        theme_color: "#171614",
        background_color: "#F7F3EC",
        display: "standalone",
        orientation: "any",
        // Relative URLs resolve against the manifest location, so the same
        // manifest works at "/" and under a GitHub Pages subpath.
        start_url: "./",
        scope: "./",
        categories: ["lifestyle", "business"],
        icons: [
          {
            src: "pwa-192x192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "pwa-maskable-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        navigateFallback: "index.html",
        navigateFallbackDenylist: [/^\/api\//],
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        cleanupOutdatedCaches: true,
        // Push/notificationclick handlers live in a plain file so Workbox can
        // regenerate the rest of the worker without touching them.
        importScripts: ["push-sw.js"],
        // Keep clientsClaim so the newly activated worker takes control as
        // soon as the update module sends SKIP_WAITING. Do not skipWaiting
        // unconditionally: that is what would interrupt an active form.
        clientsClaim: true,
        runtimeCaching: [
          {
            urlPattern: ({ url }) =>
              url.pathname.startsWith("/api/") ||
              url.hostname.endsWith(".supabase.co"),
            handler: "NetworkOnly",
          },
        ],
      },
    }),
  ],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:8787",
        changeOrigin: true,
      },
    },
  },
  preview: {
    port: 4173,
    proxy: {
      "/api": {
        target: "http://localhost:8787",
        changeOrigin: true,
      },
    },
  },
});
