<template>
  <!-- One reward: an emblem cut out of facets, in a frame whose metal tells the rank. The same in both themes. Its name stands beside it. -->
  <svg viewBox="0 0 64 64" aria-hidden="true" :style="{ '--hue': `var(--color-monster-${emblem.hue})` }">
    <defs>
      <linearGradient :id="`${key}-metal`" x1="0" y1="0" x2="1" y2="1">
        <stop v-for="(share, index) in SHEEN" :key="index" :offset="index / (SHEEN.length - 1)" :style="{ stopColor: metal(share) }" />
      </linearGradient>
      <radialGradient :id="`${key}-field`" cx=".5" cy=".4" r=".7">
        <stop offset="0" class="field-light" /><stop offset="1" class="field-dark" />
      </radialGradient>
      <g :id="`${key}-half`">
        <path v-for="[tone, path] in emblem.facets" :key="path" :d="path" :class="tone" />
      </g>
    </defs>
    <path :d="frame" :fill="`url(#${key}-metal)`" class="rim" />
    <path :d="frame" transform="translate(32 32) scale(.88) translate(-32 -32)" :fill="`url(#${key}-field)`" class="rim" />
    <path :d="frame" transform="translate(32 32) scale(.83) translate(-32 -32)" :stroke="`url(#${key}-metal)`" class="inlay" />
    <g :transform="`translate(32 ${emblem.y ?? 32}) scale(${emblem.size ?? 0.92})`">
      <use :href="`#${key}-half`" />
      <!-- The light comes from the left, so the mirrored half is darker. -->
      <use :href="`#${key}-half`" transform="scale(-1 1)" class="shaded" />
    </g>
  </svg>
</template>

<script setup lang="ts">
import type { RewardId } from "@polyglot/core/rewards";
import { computed, useId } from "vue";

/** `t1` (darkest) to `t5` are shades of the emblem's hue; the rest are fixed. */
type Tone = "t1" | "t2" | "t3" | "t4" | "t5" | "pale" | "bone" | "dark" | "eye" | "red" | "steel" | "steel-dark" | "brass";

interface Emblem {
  hue: string;
  /** Colour of the frame. */
  metal: string;
  /** The left half, around x = 0; the right one is its mirror. */
  facets: readonly (readonly [Tone, string])[];
  size?: number;
  y?: number;
}

const props = defineProps<{ id: RewardId }>();

const HEXAGON = "M32 1.500L58.5 16.500V47.500L32 62.5 5.5 47.500V16.500Z";
const SHIELD = "M32 1.500L58 8V33Q57 52 32 62.5 7 52 6 33V8Z";
/** How light the metal is along the frame: polished, not flat. */
const SHEEN = [0.55, 0.1, 0.4, -0.35, 0.25, -0.25];

const EMBLEMS: Record<RewardId, Emblem> = {
  fox: {
    hue: "ginger",
    metal: "graphite",
    facets: [
      ["t2", "M-18-20L-6-9-16-1z"],
      ["dark", "M-15.5-14L-9-8-14.5-4z"],
      ["t4", "M0-9L-6-9-5 3 0 7z"],
      ["t3", "M-6-9L-16-1-5 3z"],
      ["pale", "M-16-1L-20 7-7 15-5 3z"],
      ["bone", "M-20 7L-7 15-9 9z"],
      ["t5", "M0 7L-5 3-7 15 0 21z"],
      ["dark", "M0 21L-3.5 17.5 0 16z"],
      ["dark", "M-13 1L-5.5 4-9.5 5.500z"],
    ],
  },
  owl: {
    hue: "chestnut",
    metal: "ginger",
    facets: [
      ["t2", "M-17-1L-17 11-8 20 0 23V4z"],
      ["t3", "M-17 11L-8 20-6 9z"],
      ["t1", "M0 23L-8 20-4 10 0 13z"],
      ["bone", "M-16-1L-14 8-8 11-2 8-1 0-8-4z"],
      ["pale", "M-14 8L-8 11-2 8-8 5z"],
      ["eye", "M-13 2L-10-2H-6L-3 2-6 7H-10z"],
      ["dark", "M-10.5 2L-8-1-5.5 2-8 5z"],
      ["t3", "M-18-21L-4-10 0 1-17-2z"],
      ["t2", "M-18-21L-17-2-10-5z"],
      ["t4", "M0-13L-4-10-3-3 0 2z"],
      ["brass", "M0 2L-3 6 0 14z"],
    ],
  },
  wolf: {
    hue: "graphite",
    metal: "silver",
    facets: [
      ["t2", "M-15-23L-4-11-14-4z"],
      ["dark", "M-13-17L-7-10-12.5-7z"],
      ["t5", "M0-12L-4-11-4 2 0 6z"],
      ["t4", "M-4-11L-14-4-4 2z"],
      ["t2", "M-14-4L-20 4-14 5-17 11-8 12-4 2z"],
      ["t3", "M-14-4L-14 5-8 12-4 2z"],
      ["pale", "M0 6L-4 2-8 12-4 19 0 21z"],
      ["bone", "M-8 12L-4 19 0 21V17L-4 14z"],
      ["dark", "M0 18L-3.5 13.5 0 12z"],
      ["dark", "M-13-1L-4.5 3.5-9.5 5z"],
      ["eye", "M-11 .800L-6 3.5-9 4z"],
    ],
  },
  bear: {
    hue: "chestnut",
    metal: "yellow",
    facets: [
      ["t2", "M-18-13L-14-20-7-17-13-7z"],
      ["dark", "M-15.5-13L-13-16.5-9.5-14.5-13-9.500z"],
      ["t4", "M0-15L-7-17-5 0 0 3z"],
      ["t3", "M-7-17L-13-7-17 4-5 0z"],
      ["t2", "M-17 4L-14 15-7 19-7 11-5 0z"],
      ["t1", "M-17 4L-14 15-9 9z"],
      ["bone", "M0 3L-5 0-8 11-7 19 0 22z"],
      ["pale", "M0 3L-5 0-8 11 0 9z"],
      ["dark", "M0 6L-5 6-3 10.5 0 12.500z"],
      ["dark", "M0 12L-.6 16-5 17.5 0 18z"],
      ["dark", "M-12 0L-5.5 2.5-9 4.500z"],
    ],
  },
  lion: {
    hue: "yellow",
    metal: "drop",
    size: 0.88,
    facets: [
      ["t2", "M0-24L-9-22-12-15-20-13-18-5-23 1-18 7-19 15-12 16-7 23 0 25z"],
      ["t3", "M0-24L-9-22-7-11 0-13z"],
      ["t1", "M-9-22L-12-15-7-11z"],
      ["t1", "M-20-13L-18-5-13-4z"],
      ["t3", "M-12-15L-20-13-13-4-7-11z"],
      ["t3", "M-23 1L-18 7-12 4-13-4z"],
      ["t1", "M-19 15L-12 16-9 12-18 7z"],
      ["t5", "M0-13L-7-11-4 1 0 4z"],
      ["t4", "M-7-11L-13-4-12 4-4 1z"],
      ["t3", "M-12 4L-9 12-6 14-4 1z"],
      ["pale", "M0 4L-4 1-7 12-3 18 0 19z"],
      ["bone", "M-7 12L-3 18 0 19V13z"],
      ["dark", "M0 6L-4.5 6 0 12z"],
      ["dark", "M-12-1L-4.5 2.5-9 4z"],
    ],
  },
  dragon: {
    hue: "red",
    metal: "gold",
    facets: [
      ["bone", "M-6-9L-15-24-22-9-17-13-12-4z"],
      ["pale", "M-15-24L-22-9-17-13z"],
      ["t1", "M-14 2L-23-1-19 7-22 14-12 12-8 7z"],
      ["t2", "M-23-1L-19 7-8 7-14 2z"],
      ["t5", "M0-17L-3-10-4 0 0 4z"],
      ["t4", "M0-17L-6-9-12-4-4 0z"],
      ["t2", "M-12-4L-14 2-8 7-10 14-5 9-4 0z"],
      ["t3", "M-12-4L-14 2-4 0z"],
      ["t4", "M0 4L-4 0-5 9-8 16-4 21 0 22z"],
      ["t3", "M-5 9L-8 16-4 21 0 22V15z"],
      ["dark", "M-6 15.500L-2.5 17.5-5 18.500z"],
      ["dark", "M-13-.500L-4 3-9 6z"],
      ["eye", "M-11 1L-5.5 3-8.5 4.500z"],
    ],
  },
  study_torch: {
    hue: "ginger",
    metal: "graphite",
    y: 31,
    facets: [
      ["t3", "M0-24L-6-15-9-6-6 1 0 3z"],
      ["t2", "M-9-6L-12-9-11-1-6 1z"],
      ["t5", "M0-14L-4-6-3 0 0 3z"],
      ["brass", "M0 3H-9L-7 8H0z"],
      ["steel-dark", "M0 8H-5L-3 24H0z"],
      ["steel", "M0 8H-2L-1 24H0z"],
      ["dark", "M0 13H-4.400L-4 16H0z"],
    ],
  },
  study_compass: {
    hue: "drop",
    metal: "ginger",
    facets: [
      ["steel-dark", "M0-22L-15.5-15.500-22 0-15.5 15.5 0 22V18L-12.700 12.700-18 0-12.700-12.700 0-18z"],
      ["t1", "M0-18L-12.700-12.700-18 0-12.700 12.700 0 18z"],
      ["t3", "M-12-12L-3-6-6-3z"],
      ["t3", "M-12 12L-3 6-6 3z"],
      ["pale", "M-18 0L-4-4 0 0z"],
      ["steel-dark", "M-18 0L-4 4 0 0z"],
      ["red", "M0-20L-4-4 0 0z"],
      ["bone", "M0 20L-4 4 0 0z"],
      ["brass", "M0-3L-3 0 0 3z"],
    ],
  },
  study_summit: {
    hue: "drop",
    metal: "silver",
    y: 33,
    facets: [
      ["t2", "M-15-3L-24 17H-8z"],
      ["t3", "M-15-3L-19 6-15 9-8 17-5 8z"],
      ["pale", "M-15-3L-18 4-15 3-13 6-11 3z"],
      ["t4", "M0-23L-9-7-15 17H-6z"],
      ["t5", "M0-23L-6 17H0z"],
      ["pale", "M0-23L-8-9-5-10-3-4 0-8z"],
      ["bone", "M0-23L-3-4 0-8z"],
      ["t1", "M-24 17H0V21H-20z"],
    ],
  },
  study_lighthouse: {
    hue: "red",
    metal: "yellow",
    y: 31,
    facets: [
      ["eye", "M-4-15L-24-20V-8L-4-11z"],
      ["t2", "M0-24L-7-17H0z"],
      ["dark", "M0-17H-5V-9H0z"],
      ["eye", "M0-16H-3V-10H0z"],
      ["steel-dark", "M0-9H-8V-6H0z"],
      ["pale", "M0-6H-6L-7 2H0z"],
      ["t3", "M0 2H-7L-8 10H0z"],
      ["pale", "M0 10H-8L-9 18H0z"],
      ["steel-dark", "M0 18H-16L-19 24H0z"],
    ],
  },
  study_crown: {
    hue: "yellow",
    metal: "gold",
    facets: [
      ["t4", "M0-20L-6-3 0 9z"],
      ["t3", "M-6-3L-12-14-15 9H0z"],
      ["t2", "M-12-14L-14 1-22-9-19 9H-13z"],
      ["t5", "M0-20L-3-6 0 9z"],
      ["t1", "M0 9H-19L-18 17H0z"],
      ["t4", "M0 9H-19L-18.700 11.500H0z"],
      ["red", "M0 11L-3 14 0 17z"],
      ["pale", "M-10 12L-12 14-10 16-8 14z"],
      ["pale", "M-12-17L-14-14.500-12-12-10-14.500z"],
      ["pale", "M-22-12L-24-9.500-22-7-20-9.500z"],
      ["red", "M0-24L-3-20.500 0-17z"],
    ],
  },
  team_squad: {
    hue: "drop",
    metal: "ginger",
    y: 30,
    facets: [
      ["steel", "M-17-21L-12.5-19.5 10 9 7 11.500z"],
      ["steel-dark", "M-17-21L-16-16.5 4 13.5 7 11.500z"],
      ["brass", "M1.5 15.500L13 6.5 15 9 3.5 18z"],
      ["dark", "M8 14.500L11 12.2 16 18.5 13 21z"],
      ["brass", "M13 21L16 18.5 18.5 19.5 18 22.5 15 23.500z"],
    ],
  },
  team_crew: {
    hue: "drop",
    metal: "silver",
    y: 30,
    facets: [
      ["dark", "M0-24H-1V6H0z"],
      ["pale", "M0-20L-16-18Q-12-9-15 0L0 2z"],
      ["red", "M-5.3-19.300L-10.6-18.700Q-7.5-9-10 .700L-5 1.300Q-3-9-5.3-19.300z"],
      ["t1", "M-19 18Q-10 16 0 21V26H-14z"],
      ["brass", "M-19 5L-23-6-18-9-17-5-19.5-4-14 6z"],
      ["steel-dark", "M0 5H-19Q-17 15-9 18L0 19z"],
      ["steel", "M0 5H-19L-18 9H0z"],
      ["brass", "M-14 5L-10.5 8.5-14 12-17.5 8.500z"],
      ["red", "M-7 5L-3.5 8.5-7 12-10.5 8.500z"],
      ["brass", "M0 5L-3.5 8.5 0 12z"],
      ["t3", "M-19.5 17Q-15 14-10 18T0 18V20Q-5 21-10 20T-18 19.5z"],
    ],
  },
  team_legion: {
    hue: "yellow",
    metal: "gold",
    y: 31,
    facets: [
      ["red", "M0-26Q-8-26-13-17L-10-11Q-6-15 0-15z"],
      ["steel-dark", "M-12 2L-9 22 0 23V0z"],
      ["dark", "M-12 0L-9 22 0 23V0z"],
      ["t5", "M0-16L-5-14-4-1 0 1z"],
      ["t4", "M-5-14L-12-8-14 0-4-1z"],
      ["t3", "M-14 0L-4-1-3 2-12 3-11 8-5 9-4 21-9 23-15 15z"],
      ["t2", "M-14 0L-12 3-11 8-15 15z"],
      ["t2", "M-15 15L-9 23-4 21-5 14z"],
      ["t5", "M0 1L-3 1-2 11 0 13z"],
    ],
  },
};

const key = useId();
const emblem = computed(() => EMBLEMS[props.id]);
const frame = computed(() => (props.id.startsWith("team_") ? SHIELD : HEXAGON));

function metal(light: number): string {
  const [mixed, share] = light >= 0 ? ["eye", light] : ["pupil", -light];
  return `color-mix(in srgb, var(--color-monster-${mixed}) ${share * 100}%, var(--color-monster-${emblem.value.metal}))`;
}
</script>

<style scoped>
.rim { stroke: var(--color-monster-pupil); stroke-width: 1; stroke-linejoin: round; }
.inlay { fill: none; stroke-width: 0.7; opacity: 0.55; }
.field-light { stop-color: color-mix(in srgb, var(--hue) 28%, var(--color-monster-tile)); }
.field-dark { stop-color: color-mix(in srgb, var(--color-monster-tile) 55%, var(--color-monster-shadow)); }
.shaded { filter: brightness(0.78); }
.t1 { fill: color-mix(in srgb, var(--hue) 42%, var(--color-monster-shadow)); }
.t2 { fill: color-mix(in srgb, var(--hue) 65%, var(--color-monster-shadow)); }
.t3 { fill: color-mix(in srgb, var(--hue) 85%, var(--color-monster-shadow)); }
.t4 { fill: color-mix(in srgb, var(--hue) 88%, var(--color-monster-eye)); }
.t5 { fill: color-mix(in srgb, var(--hue) 68%, var(--color-monster-eye)); }
.pale { fill: var(--color-monster-silver); }
.bone { fill: color-mix(in srgb, var(--color-monster-graphite) 28%, var(--color-monster-silver)); }
.dark { fill: var(--color-monster-pupil); }
.eye { fill: var(--color-monster-gold); }
.red { fill: color-mix(in srgb, var(--color-monster-red) 85%, var(--color-monster-shadow)); }
.steel { fill: color-mix(in srgb, var(--color-monster-graphite) 20%, var(--color-monster-silver)); }
.steel-dark { fill: color-mix(in srgb, var(--color-monster-graphite) 75%, var(--color-monster-silver)); }
.brass { fill: color-mix(in srgb, var(--color-monster-yellow) 80%, var(--color-monster-shadow)); }
</style>
