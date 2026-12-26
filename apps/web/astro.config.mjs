import { defineConfig } from "astro/config";
import vue from "@astrojs/vue";
import { serviceWorker } from "./scripts/service-worker.ts";

// Tailwind 3 runs through postcss.config.mjs: @astrojs/tailwind stopped at astro 5.

export default defineConfig({
  // web-api serves the built files with @fastify/static, so there is no Node adapter.
  output: "static",
  // "always" would 404 the dev `/api` proxy before Vite forwards it; pages still link with a slash.
  trailingSlash: "ignore",
  // astro 7 defaults to "jsx", which drops whitespace between inline elements.
  compressHTML: true,
  integrations: [vue(), serviceWorker()],
  vite: {
    // A font small enough to inline becomes a data: URL, which the page's security policy (web-api csp.ts) refuses.
    build: { assetsInlineLimit: (file) => (file.endsWith(".woff2") ? false : undefined) },
    server: {
      // In production the API shares the origin; in dev web-api listens on its own port.
      // WEB_API_URL lets parallel worktrees each run their own API instead of sharing :3002.
      proxy: { "/api": process.env.WEB_API_URL ?? "http://localhost:3002" },
    },
  },
});
