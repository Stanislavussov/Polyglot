import type { Config } from "tailwindcss";

// Every colour is a CSS variable from src/styles/tokens.css, so a palette swap never touches this file.
const config: Config = {
  content: ["./src/**/*.{astro,html,js,ts,vue}"],
  theme: {
    extend: {
      // Material 3's shape scale: sm 8 = lg, medium 12 = xl, large 16 = 2xl and extra-large 28 = 3xl (Tailwind's is 24).
      borderRadius: { "3xl": "1.75rem" },
      // text-primary reads primary-text: the fill blue is too dark for text on the dark theme.
      textColor: { primary: { DEFAULT: "var(--color-primary-text)" } },
      // The whole type scale: 17 captions, 19 body, 22 titles, 26/32 display; lg is deliberately unused.
      // The sizes are variables of src/styles/tailwind.css, because a game being played has a smaller set (.game-type).
      // xs is the navigation bar label (13, and M3's 12 on a narrow phone: five of them share its width) and nothing else.
      fontSize: {
        xs: ["var(--text-xs)", { lineHeight: "1rem" }],
        sm: ["var(--text-sm)", { lineHeight: "var(--leading-sm)" }],
        base: ["var(--text-base)", { lineHeight: "var(--leading-base)" }],
        xl: ["var(--text-xl)", { lineHeight: "1.75rem" }],
        "2xl": ["var(--text-2xl)", { lineHeight: "2rem" }],
        "3xl": ["var(--text-3xl)", { lineHeight: "2.25rem" }],
      },
      colors: {
        canvas: "var(--color-canvas)",
        surface: {
          DEFAULT: "var(--color-surface)",
          muted: "var(--color-surface-muted)",
          overlay: "var(--color-surface-overlay)",
        },
        line: "var(--color-line)",
        "control-line": "var(--color-control-line)",
        ink: { DEFAULT: "var(--color-ink)", muted: "var(--color-ink-muted)" },
        primary: {
          DEFAULT: "var(--color-primary)",
          off: "var(--color-primary-off)",
          fg: "var(--color-primary-fg)",
          soft: "var(--color-primary-soft)",
          "soft-fg": "var(--color-primary-soft-fg)",
        },
        secondary: { DEFAULT: "var(--color-secondary)", fg: "var(--color-secondary-fg)" },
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
      boxShadow: {
        level1: "var(--shadow-level1)",
        level2: "var(--shadow-level2)",
        level3: "var(--shadow-level3)",
        dock: "var(--shadow-dock)",
      },
      // M3's standard easing, for every transition.
      transitionTimingFunction: { DEFAULT: "cubic-bezier(0.2, 0, 0, 1)" },
    },
  },
  plugins: [],
};

export default config;
