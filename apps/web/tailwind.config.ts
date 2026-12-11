import type { Config } from "tailwindcss";

// Every colour is a CSS variable from src/styles/tokens.css, so a palette swap never touches this file.
const config: Config = {
  content: ["./src/**/*.{astro,html,js,ts,vue}"],
  theme: {
    extend: {
      // Every plain `border`, `border-t`, `divide-y` is 2px: hairlines vanished on dark surfaces.
      borderWidth: { DEFAULT: "2px" },
      // text-primary reads primary-text: the fill blue is too dark for text on the dark theme.
      textColor: { primary: { DEFAULT: "var(--color-primary-text)" } },
      // The whole type scale: 15 captions, 17 body, 20 titles, 24/30 display. xs and lg are deliberately unused.
      fontSize: {
        sm: ["0.9375rem", { lineHeight: "1.375rem" }],
        base: ["1.0625rem", { lineHeight: "1.625rem" }],
      },
      colors: {
        canvas: "var(--color-canvas)",
        surface: { DEFAULT: "var(--color-surface)", muted: "var(--color-surface-muted)" },
        silhouette: "var(--color-silhouette)",
        line: "var(--color-line)",
        "control-line": "var(--color-control-line)",
        ink: { DEFAULT: "var(--color-ink)", muted: "var(--color-ink-muted)" },
        primary: {
          DEFAULT: "var(--color-primary)",
          hover: "var(--color-primary-hover)",
          edge: "var(--color-primary-edge)",
          off: "var(--color-primary-off)",
          fg: "var(--color-primary-fg)",
          soft: "var(--color-primary-soft)",
          "soft-fg": "var(--color-primary-soft-fg)",
        },
        danger: { DEFAULT: "var(--color-danger)", soft: "var(--color-danger-soft)" },
        warning: { soft: "var(--color-warning-soft)", fg: "var(--color-warning-fg)" },
        accent: { DEFAULT: "var(--color-accent)", fg: "var(--color-accent-fg)" },
        ring: "var(--color-ring)",
        // The dim behind dialogs: dark in both themes (ink turns light in dark mode and lit the page up).
        scrim: "var(--color-scrim)",
        // One per app section (src/lib/hues.ts); fg is the text on a solid hue.
        hue: {
          blue: { DEFAULT: "var(--color-hue-blue)", soft: "var(--color-hue-blue-soft)" },
          yellow: { DEFAULT: "var(--color-hue-yellow)", soft: "var(--color-hue-yellow-soft)" },
          green: { DEFAULT: "var(--color-hue-green)", soft: "var(--color-hue-green-soft)" },
          violet: { DEFAULT: "var(--color-hue-violet)", soft: "var(--color-hue-violet-soft)" },
          red: { DEFAULT: "var(--color-hue-red)", soft: "var(--color-hue-red-soft)" },
          fg: "var(--color-hue-fg)",
        },
        // Sign-in buttons, one look for every provider (Google's branding guidelines).
        provider: {
          DEFAULT: "var(--color-provider)",
          line: "var(--color-provider-line)",
          fg: "var(--color-provider-fg)",
        },
        brand: { telegram: "var(--color-brand-telegram)" },
        sidebar: {
          DEFAULT: "var(--color-sidebar)",
          fg: "var(--color-sidebar-fg)",
          muted: "var(--color-sidebar-muted)",
          hover: "var(--color-sidebar-hover)",
          active: "var(--color-sidebar-active)",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)"],
        display: ["var(--font-display)"],
      },
      backgroundImage: {
        "surface-sheen": "var(--gradient-surface)",
      },
      boxShadow: {
        card: "var(--shadow-card)",
        soft: "var(--shadow-soft)",
        primary: "var(--shadow-primary)",
        dock: "var(--shadow-dock)",
        edge: "var(--shadow-edge)",
        well: "var(--shadow-well)",
      },
    },
  },
  plugins: [],
};

export default config;
