<template>
  <!-- One reward: a silly somebody, the same in both themes. Its name stands beside it. -->
  <svg viewBox="0 0 64 64" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">
    <!-- A pale tile behind: the dark limbs and hats are lost on the dark theme without it. -->
    <rect width="64" height="64" rx="16" class="tile" :style="{ '--tile': `var(--color-monster-${TILE[id]})` }" />
    <g transform="translate(6.4 6.4) scale(.8)">
    <template v-if="id === 'sock'">
      <path d="M22 17Q6 28 4 50l9-4 4 7 8-8z" class="drop edge" />
      <path d="M20 10h22v26q0 4 5 6l6 2c9 4 7 16-3 16H33q-13 0-13-14z" class="red edge" />
      <path d="M20 35h22M20 42h25" class="stripe" />
      <path d="M49 60c11 0 12-13 3-16q-6 6-3 16z" class="gold edge" />
      <circle cx="58" cy="52" r="3.6" class="blush edge" />
      <rect x="17.5" y="4" width="27" height="9" rx="4.5" class="white edge" />
    </template>
    <template v-else-if="id === 'potato'">
      <path d="M13 38c-3-14 7-24 20-23 14 0 21 11 19 24-2 14-8 21-20 21S15 52 13 38z" class="potato edge" />
      <path d="M20 51h.1M44 50h.1M47 44h.1M18 44h.1" class="dots" />
      <path d="M22 12v7q10 5 21 0v-7z" class="dark" />
      <path d="M32 3l22 8-22 8-22-8z" class="dark" />
      <path d="M32 11l17 3v9" class="line gold-line" /><circle cx="49" cy="25" r="2.5" class="gold edge" />
      <path d="M13 39Q4 42 6 50M52 39q8 0 7-9" class="limb" />
    </template>
    <template v-else-if="id === 'cactus'">
      <path d="M25 40H14q-8 0-8-9v-7M39 40h11q8 0 8-9v-7" class="arm-edge" />
      <path d="M25 40H14q-8 0-8-9v-7M39 40h11q8 0 8-9v-7" class="arm" />
      <path d="M20 52V21a12 12 0 0 1 24 0v31z" class="green edge" />
      <path d="M24 13l-3-3M40 13l3-3M20 45l-4 2M44 45l4 2M11 37l-3 4M53 37l3 4" class="line thin" />
      <path d="M32 10q-8 0-6-5 4-2 6 1 2-3 6-1 2 5-6 5z" class="rose edge" />
      <path d="M16 49h32l-4 12H20z" class="ginger edge" />
      <path d="M32 58q-5-3-4-5 2-2 4 0 2-2 4 0 1 2-4 5z" class="white" />
    </template>
    <template v-else-if="id === 'duck'">
      <path d="M8 38q8 3 14 0 8-5 20-2 8 2 15-5 3 28-23 29Q9 60 8 38z" class="gold edge" />
      <circle cx="25" cy="23" r="16" class="gold edge" />
      <path d="M22 8q-1-6 5-6-1 3 3 3" class="line thin" />
      <path d="M8 26q-8 1-7 5 9 5 18 0 0-5-11-5z" class="ginger edge" />
      <path d="M7 15h33l-1 5q-2 5-7 5t-7-6h-3q-1 6-7 6t-7-5z" class="dark" />
      <path d="M13 18l-2 3M30 18l-2 3" class="shine" />
      <path d="M23 38l5 1-1 5 3 9-5 4-4-5 3-8z" class="red edge" />
      <path d="M38 44q9 6 15-3-2 12-10 11" class="line thin" />
    </template>
    <template v-else-if="id === 'avocado'">
      <path d="M17 41L5 30M47 41L58 20M26 55l-6 6h-5M39 54l11 3 3-4" class="limb" />
      <path d="M58 20V13M58 20l4-4" class="limb" />
      <path d="M32 5c9 0 11 9 13 17 3 9 7 13 6 21-1 10-9 15-19 15s-18-5-19-15c-1-8 3-12 6-21 2-8 4-17 13-17z" class="green edge" />
      <path d="M32 9c6 0 8 8 10 15 2 7 6 12 5 19-1 7-7 11-15 11s-14-4-15-11c-1-7 3-12 5-19 2-7 4-15 10-15z" class="blond" />
      <!-- Its stone is a disco ball. -->
      <circle cx="32" cy="43" r="8.5" class="violet edge" />
      <path d="M24 40h16M24 46h16M32 34.500q-6 8 0 17M32 34.500q6 8 0 17" class="shine fine" />
      <path d="M20 15q12-5 24 0" class="headband" />
      <path d="M7 10v8M3 14h8M56 41v6M53 44h6" class="line gold-line" />
    </template>
    <template v-else-if="id === 'dumpling'">
      <path d="M12 34Q3 46 5 61h54q2-15-7-27z" class="red edge" />
      <path d="M6 58h52" class="fur" />
      <path d="M6 44c0-14 11-25 26-25s26 11 26 25c0 9-12 13-26 13S6 53 6 44z" class="dough edge" />
      <path d="M23 22l2 5M32 20v6M41 22l-2 5" class="line thin" />
      <path d="M18 21L14 5l10 6 8-9 8 9 10-6-4 16q-14-5-28 0z" class="gold edge" />
      <circle cx="32" cy="13" r="2.6" class="red" /><circle cx="22" cy="15.5" r="1.8" class="drop" /><circle cx="42" cy="15.5" r="1.8" class="drop" />
      <path d="M32 45q-4-4-8 0-4 4-9-1 2 9 10 8 5 0 7-4 2 4 7 4 8 1 10-8-5 5-9 1-4-4-8 0z" class="chestnut" />
    </template>
    <template v-else-if="id === 'team_peas'">
      <path d="M3 24Q32 74 61 24q3 38-29 38T3 24z" class="green edge" />
      <circle cx="14" cy="33" r="9.5" class="mint edge" /><circle cx="50" cy="33" r="9.5" class="mint edge" />
      <circle cx="32" cy="35" r="13" class="mint edge" />
      <path d="M3 24Q10 50 32 51T61 24q3 38-29 38T3 24z" class="green edge" />
      <path d="M61 24q-2-8 2-11" class="limb" />
      <!-- The leader wears a cap back to front, the small ones a bandana and a mohawk. -->
      <path d="M20 29a12.5 12.5 0 0 1 24 0q-12-5-24 0z" class="red edge" /><path d="M43 26l8-1" class="line cap" />
      <path d="M5 29q9-6 18 0l-1-3q-8-7-16 0z" class="violet edge" />
      <path d="M46 24l-1-7 4 4 2-6 2 6 4-3-2 7z" class="rose edge" />
    </template>
    <template v-else-if="id === 'team_sausages'">
      <path d="M13 26L1 55l8-2 5 6 7-11zM51 26l12 29-8-2-5 6-7-11z" class="drop edge" />
      <path d="M22 18L16 48h32l-6-30z" class="violet edge" />
      <rect x="7" y="20" width="15" height="40" rx="7.5" class="rose edge" />
      <rect x="42" y="20" width="15" height="40" rx="7.5" class="ginger edge" />
      <rect x="23.5" y="6" width="17" height="54" rx="8.5" class="red edge" />
      <path d="M7 27h15v7H7zM42 27h15v7H42zM23.5 15h17v8h-17z" class="dark" />
      <path d="M32 34l6 4-6 8-6-8z" class="gold edge" />
      <path d="M22 45l3 3M42 45l-3 3" class="limb" />
      <path d="M28 6q4-8 8 0" class="line mustard" />
    </template>
    <template v-else>
      <path d="M12 24Q2 12 0 30q0 9 9 10zM52 24Q62 12 64 30q0 9-9 10z" class="white edge" />
      <path d="M10 25Q32 14 54 25L33 62q-1 1-2 0z" class="gold edge" />
      <path d="M18 38v6q2 4 4 0v-3M43 41v8q-2 4-4 0" class="cheese" />
      <circle cx="22" cy="27" r="2.5" class="red" /><circle cx="33" cy="52" r="3.5" class="red" /><circle cx="46" cy="28" r="2.5" class="red" />
      <path d="M8 27q24-14 48 0" class="crust-edge" /><path d="M8 27q24-14 48 0" class="crust" />
      <path d="M27 18L33 0l5 18z" class="rose edge" /><path d="M29.5 12l6-2M31 7l3.5-1" class="shine fine" />
      <path d="M38 17q6-8 11-2" class="hair violet-line" /><path d="M43 19q7-6 11 1" class="hair drop-line" /><path d="M48 22q7-4 9 4" class="hair mint-line" />
    </template>

    <template v-for="[x, y, r, dx, dy] in FACE[id].eyes" :key="`${x}-${y}`">
      <circle :cx="x" :cy="y" :r="r" class="white edge" /><circle :cx="x + dx" :cy="y + dy" :r="r * 0.5" class="dark" />
    </template>
    <path v-for="grin in FACE[id].grins" :key="grin" :d="grin" class="dark" />
    <path v-for="tooth in FACE[id].teeth" :key="tooth" :d="tooth" class="white" />
    <path v-for="line in FACE[id].lines" :key="line" :d="line" class="line thin" />
    </g>
  </svg>
</template>

<script setup lang="ts">
import type { RewardId } from "@polyglot/core/rewards";

interface Face {
  /** Centre, radius and where the pupil looks. */
  eyes?: readonly (readonly [x: number, y: number, r: number, dx: number, dy: number])[];
  /** Open mouths. */
  grins?: readonly string[];
  teeth?: readonly string[];
  /** Brows, closed eyes, thin smiles. */
  lines?: readonly string[];
}

defineProps<{ id: RewardId }>();

const TILE: Record<RewardId, string> = {
  sock: "gold",
  potato: "mint",
  cactus: "rose",
  duck: "drop",
  avocado: "violet",
  dumpling: "green",
  team_peas: "gold",
  team_sausages: "mint",
  team_pizza: "violet",
};

const FACE: Record<RewardId, Face> = {
  sock: {
    eyes: [[25.5, 21, 5.5, 1.5, 1], [37, 20, 4.2, -1, 1]],
    grins: ["M24 29q7 3 14-1-1 8-7 8t-7-7z"],
    teeth: ["M27 30h4v3h-4z"],
  },
  potato: {
    eyes: [[24, 33, 7, 1.5, 1.5], [41, 33, 7, -1.5, 1.5]],
    lines: ["M31 32q1.5-2 3 0", "M27 47q6 5 13-1"],
    teeth: ["M31 48.500h4v4h-4z"],
  },
  cactus: {
    eyes: [[27, 25, 4.8, 0.8, -1], [37.5, 25, 4.8, -0.8, -1]],
    grins: ["M25 33h14q0 9-7 9t-7-9z"],
    teeth: ["M27 33h10v2.500h-10z"],
  },
  duck: {},
  avocado: {
    eyes: [[27, 23, 4.8, 0, -1.5], [37, 23, 4.8, 1.5, 0]],
    grins: ["M28 29.500h9q-1 4.5-4.5 4.500t-4.5-4.500z"],
  },
  dumpling: { eyes: [[24, 37, 5, 0.5, 2], [40, 37, 5, -0.5, 2]], lines: ["M18 31l10 1", "M46 31l-10 1"] },
  team_peas: {
    eyes: [[28, 36, 4.5, 1, 1], [37, 36, 4.5, -1, 1], [11, 34, 2.8, 1, 0], [18, 34, 2.8, 1, 0], [47, 33, 3.4, -1, 0.5], [54, 33, 2.4, -0.8, 0.5]],
    grins: ["M27 42h11q-1 6-5.5 6t-5.5-6z"],
    teeth: ["M30 42h3v2.500h-3z"],
    lines: ["M12 39q3 2 5-1", "M48 39h5"],
  },
  team_sausages: {
    eyes: [[28.5, 19, 3.2, 0.6, 0], [35.5, 19, 3.2, -0.6, 0], [11.5, 30.5, 2.8, 0.8, 0], [18, 30.5, 2.8, 0.8, 0], [46.5, 30.5, 2.8, -0.8, 0], [53, 30.5, 2.8, -0.8, 0]],
    grins: ["M27 26h10q-1 5-5 5t-5-5z", "M11 38h7q-1 4-3.5 4t-3.5-4z"],
    lines: ["M47 40q3-3 6 0"],
  },
  team_pizza: {
    eyes: [[26, 33, 5, 1.2, 1], [38, 33, 5, -1.2, 1]],
    grins: ["M26 41h12q-1 7-6 7t-6-7z"],
    teeth: ["M28 41h3v2.500h-3zM33 41h3v2.500h-3z"],
  },
};
</script>

<style scoped>
.edge { stroke: var(--color-monster-pupil); stroke-width: 1.6; }
.line, .limb, .shine, .stripe, .dots, .arm, .arm-edge, .headband, .fur, .cheese, .crust, .crust-edge, .hair { fill: none; }
.line { stroke: var(--color-monster-pupil); stroke-width: 2.2; }
.line.thin { stroke-width: 1.6; }
.line.cap { stroke: var(--color-monster-red); stroke-width: 3; }
.line.gold-line { stroke: var(--color-monster-gold); stroke-width: 2; }
.line.mustard { stroke: var(--color-monster-yellow); }
.limb { stroke: var(--color-monster-pupil); stroke-width: 2.4; }
.shine { stroke: var(--color-monster-eye); stroke-width: 1.8; }
.shine.fine { stroke-width: 1; }
.stripe { stroke: var(--color-monster-gold); stroke-width: 3; stroke-linecap: butt; }
.dots { stroke: var(--color-monster-chestnut); stroke-width: 2.6; }
.arm-edge { stroke: var(--color-monster-pupil); stroke-width: 10.2; }
.arm { stroke: var(--color-monster-green); stroke-width: 7; }
.headband { stroke: var(--color-monster-red); stroke-width: 4; }
.fur { stroke: var(--color-monster-eye); stroke-width: 5; }
.cheese { stroke: var(--color-monster-gold); stroke-width: 3; }
.crust-edge { stroke: var(--color-monster-pupil); stroke-width: 9; }
.crust { stroke: var(--color-monster-ginger); stroke-width: 6; }
.hair { stroke-width: 4; }
.violet-line { stroke: var(--color-monster-violet); }
.drop-line { stroke: var(--color-monster-drop); }
.mint-line { stroke: var(--color-monster-mint); }
.tile { fill: color-mix(in srgb, var(--tile) 45%, var(--color-monster-eye)); }
.white, .dough { fill: var(--color-monster-eye); }
.dough { fill: color-mix(in srgb, var(--color-monster-blond) 35%, var(--color-monster-eye)); }
.potato { fill: color-mix(in srgb, var(--color-monster-ginger) 40%, var(--color-monster-blond)); }
.dark { fill: var(--color-monster-pupil); }
.gold { fill: var(--color-monster-gold); }
.drop { fill: var(--color-monster-drop); }
.red { fill: var(--color-monster-red); }
.rose { fill: var(--color-monster-rose); }
.blush { fill: var(--color-monster-blush); }
.ginger { fill: var(--color-monster-ginger); }
.green { fill: var(--color-monster-green); }
.mint { fill: var(--color-monster-mint); }
.violet { fill: var(--color-monster-violet); }
.blond { fill: var(--color-monster-blond); }
.chestnut { fill: var(--color-monster-chestnut); }
</style>
