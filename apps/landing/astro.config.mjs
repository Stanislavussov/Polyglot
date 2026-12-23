import { fileURLToPath } from "node:url";
import { defineConfig } from "astro/config";
import vue from "@astrojs/vue";

// Public marketing site for polyglot.monster — fully static output,
// served by nginx from `dist/` (see deploy/Dockerfile.landing).
// Tailwind 3 runs through postcss.config.mjs: @astrojs/tailwind stopped at astro 5.
export default defineConfig({
  output: "static",
  // Only renders the web app's monster and icons at build time; no Vue reaches the browser.
  integrations: [vue()],
  // astro 7 defaults to "jsx", which drops whitespace between inline elements.
  compressHTML: true,
  // Vite 8's default CSS target rewrites breakpoints into `(width>=640px)` range
  // queries, which Safari < 16.4 ignores; keep the Vite 6 target the site shipped with.
  vite: {
    build: { cssTarget: ["chrome87", "edge88", "firefox78", "safari14"] },
    // The monster's drawing needs its list of parts. From the source: on a clean machine core is not built yet here.
    resolve: {
      alias: {
        "@polyglot/core/learner-profile": fileURLToPath(
          new URL("../../packages/core/src/modules/learner-profile/rules.ts", import.meta.url),
        ),
      },
    },
  },
});
