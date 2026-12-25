import type { Config } from "tailwindcss";
import web from "../web/tailwind.config";

// The web app's theme as it is, so the site never falls behind the product again.
const config: Config = {
  presets: [web],
  content: [
    "./src/**/*.{astro,ts}",
    "../web/src/components/{Monster*,FeedMonster,FeedScene,ActivityPicture,GamePicture}.vue",
    "../web/src/lib/hues.ts",
  ],
};

export default config;
