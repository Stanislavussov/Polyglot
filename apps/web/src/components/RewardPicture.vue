<template>
  <!-- One reward: a tough somebody who does not take himself seriously, the same in both themes. Its name stands beside it. -->
  <svg viewBox="0 0 64 64" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">
    <clipPath :id="clip"><rect width="64" height="64" rx="16" /></clipPath>
    <g :clip-path="`url(#${clip})`">
      <rect width="64" height="64" :style="{ fill: `var(--color-monster-${TILE[id]})` }" />
      <!-- Comic-book rays. -->
      <path d="M32 34L-6-10 14-10zM32 34L30-10 50-10zM32 34L74-2 74 18zM32 34L74 38 74 60zM32 34L52 74 30 74zM32 34L12 74-10 62zM32 34L-10 42-10 20z" class="rays" />

      <template v-if="id === 'ninja_cat'">
        <path d="M58 6L10 60M6 6l48 54" class="blade-edge" /><path d="M58 6L10 60M6 6l48 54" class="blade" />
        <path d="M58 6l-7 8M6 6l7 8" class="hilt" /><path d="M58 6l-7 8M6 6l7 8" class="grip" />
        <path d="M53 28l10-6-2 7 3 5-11-1z" class="red edge" />
        <path d="M12 9L24 18Q32 16 40 18L52 9Q56 26 53 40 48 58 32 58T11 40Q8 26 12 9z" class="graphite edge" />
        <path d="M15.5 15l5 5-5 3zM48.5 15l-5 5 5 3z" class="rose" />
        <path d="M12 34Q32 29 52 34 52 43 48 46 32 50 16 46 12 43 12 34z" class="ginger edge" />
        <path d="M10 24Q32 18 54 24V32Q32 26 10 32z" class="red edge" />
        <path d="M24 21.500q8-1.5 16 0v6q-8-1.5-16 0z" class="silver edge" /><path d="M29 26l3-3.5 3 3.5" class="line thin" />
        <path d="M30.5 45h3l-1.5 2z" class="dark" />
      </template>

      <template v-else-if="id === 'boxer_crab'">
        <path d="M14 48L4 52M15 53l-8 7M50 48l10 4M49 53l8 7" class="limb" />
        <path d="M24 32V20M40 32V20" class="limb thick" />
        <path d="M9 44Q9 28 32 28t23 16Q53 59 32 59T9 44z" class="ginger edge" />
        <path d="M12 51q20 6 40 0l-2 5q-18 6-36 0z" class="gold edge" /><circle cx="32" cy="55" r="5" class="gold edge" /><path d="M32 52l1 2h2l-1.5 1.5.5 2-2-1-2 1 .5-2L29 54h2z" class="red" />
        <path d="M12 40Q3 36 6 28M52 40q9-4 6-12" class="limb thick" />
        <path d="M2 14Q2 4 11 4t10 9q0 3-2 5l-1 10H5l-1-6Q2 18 2 14z" class="red edge" /><path d="M5 24h13M16 18q-4-1-5-4" class="line thin white-line" />
        <path d="M62 14Q62 4 53 4t-10 9q0 3 2 5l1 10h13l1-6q2-4 2-8z" class="red edge" /><path d="M59 24H46M48 18q4-1 5-4" class="line thin white-line" />
        <path d="M22 39Q32 44 42 39 41 49 32 49T22 39z" class="dark" /><path d="M25 40.500l4 1v3.500h-4zM35 41.500l4-1v3h-4z" class="white" />
        <path d="M44 34l6 5M49 33l-4 7" class="plaster" />
      </template>

      <template v-else-if="id === 'boss_shark'">
        <path d="M14 42L-2 58l16 4zM50 42l16 16-16 4z" class="steel edge" />
        <path d="M32 2Q51 14 53 42V68H11V42Q13 14 32 2z" class="steel edge" />
        <path d="M15 44Q20 32 32 32t17 12V68H15z" class="white" />
        <path d="M15 38Q32 30 49 38 47 53 32 53T15 38z" class="dark" />
        <path d="M16 38.500Q32 31 48 38.500L45 44l-3.5-6-4 5L34 37l-2 5-2-5-3.5 6-4-5L19 44zM22 50l3-5 3.5 6.500L32 47l3.5 4.500L39 45l3 5q-10 5-20 0z" class="white" />
        <path d="M37.5 37l4 .8-2.5 5z" class="gold" />
        <path d="M11 20h42l-1 5q-1 6-8 6t-8-7h-8q-1 7-8 7t-8-6z" class="dark" /><path d="M19 23l-3 4M43 23l-3 4" class="shine" />
        <path d="M14 55q18 11 36 0" class="chain-edge" /><path d="M14 55q18 11 36 0" class="chain" />
        <path d="M25 12l3 2M39 12l-3 2" class="line thin" />
      </template>

      <template v-else-if="id === 'dj_gorilla'">
        <path d="M4 68Q6 52 32 52T60 68z" class="graphite edge" />
        <path d="M12 34Q10 6 32 6T52 34Q55 58 32 58T12 34z" class="graphite edge" />
        <path d="M32 24Q40 16 46 24 49 29 45 35 51 40 48 47 43 55 32 55T16 47Q13 40 19 35 15 29 18 24 24 16 32 24z" class="tan edge" />
        <path d="M17 26Q25 20 32 27 39 20 47 26L46 22Q38 16 32 22 26 16 18 22z" class="dark" />
        <path d="M28 38q-2 3 1 3M36 38q2 3-1 3" class="line" />
        <path d="M20 44Q32 49 44 44 42 53 32 53T20 44z" class="dark" /><path d="M23 45.500q9 3 18 0l-1 3q-8 3-16 0z" class="white" /><path d="M36 46.800l3-.6-.5 3-2.8.500z" class="gold" />
        <path d="M10 32Q8 3 32 3t22 29" class="band-edge" /><path d="M10 32Q8 3 32 3t22 29" class="band" />
        <rect x="3" y="24" width="12" height="19" rx="5" class="red edge" /><rect x="49" y="24" width="12" height="19" rx="5" class="red edge" />
        <path d="M9 30v7M55 30v7" class="shine" />
      </template>

      <template v-else-if="id === 'gamer_trex'">
        <path d="M2 70Q0 44 14 34L34 38Q46 50 44 70z" class="green edge" />
        <path d="M10 28Q8 6 30 6h14Q61 7 61 20v9q0 3-4 3H38v4h17q0 8-9 8H26Q11 43 10 28z" class="green edge" />
        <path d="M59 32l-2.5 5-2.5-5-2.5 5-2.5-5-2.5 5-2.5-5-2.5 5-2-5zM40 36l2-3.5 2 3.500zM47 36l2-3.5 2 3.500z" class="white" />
        <path d="M38 32h20" class="line thin" /><circle cx="54" cy="15" r="1.5" class="dark" />
        <path d="M3 44l-5-3 2 9-5 2 6 5-5 5 8 3" class="gold edge" />
        <path d="M13 26Q8 0 30 3" class="band-edge" /><path d="M13 26Q8 0 30 3" class="band violet-line" />
        <rect x="7" y="20" width="12" height="15" rx="5" class="violet edge" /><path d="M15 34q4 9 14 7" class="line" /><circle cx="30" cy="41" r="2.2" class="violet edge" />
        <path d="M34 52l7 2M52 50l-3 4" class="limb" />
        <path d="M36 52h22q5 0 5 9 0 4-4 3l-5-4H40l-5 4q-4 1-4-3 0-9 5-9z" class="silver edge" />
        <path d="M37 57h5M39.5 54.500v5" class="line thin" /><circle cx="54" cy="55" r="1.5" class="red" /><circle cx="57" cy="58" r="1.5" class="violet" />
      </template>

      <template v-else-if="id === 'skull_king'">
        <path d="M32 66Q4 66 5 42 6 32 12 26q0 6 4 7-3-16 8-26 0 7 5 9 0-9 7-15 0 9 6 14 3-3 3-8 8 9 6 24 3-2 3-6 8 9 6 20-3 21-28 21z" class="red edge" />
        <path d="M32 64Q10 62 11 44q1-6 5-9 2 5 5 5-2-12 4-18 3 6 7 4 5 0 7-6 6 9 4 20 3 0 5-6 6 5 5 13-2 17-21 17z" class="gold" />
        <path d="M13 36Q13 18 32 18t19 18q0 8-6 11v7q0 4-4 4H23q-4 0-4-4v-7Q13 44 13 36z" class="white edge" />
        <path d="M17 33l12 4q0 7-6 7t-6-11zM47 33l-12 4q0 7 6 7t6-11z" class="dark" /><circle cx="24" cy="38.5" r="2" class="red" /><circle cx="40" cy="38.5" r="2" class="red" />
        <path d="M32 42l-2.5 5h5z" class="dark" /><path d="M22 51.500h20M26 49v6M30 49v6M34 49v6M38 49v6" class="line thin" />
        <path d="M36.5 51.500h-3v5h4v-5z" class="gold edge fine" />
        <path d="M16 23L11 7l11 6 10-10 10 10 11-6-5 16q-16-6-32 0z" class="gold edge" /><circle cx="32" cy="14" r="2.6" class="red" /><circle cx="22" cy="17" r="1.8" class="drop" /><circle cx="42" cy="17" r="1.8" class="drop" />
      </template>

      <template v-else-if="id === 'team_raccoons'">
        <g v-for="[x, y, size, role] in TRIO" :key="role" :transform="`translate(${x} ${y}) scale(${size})`">
          <path d="M-15-12L-14-22Q-6-22-4-17H4Q6-22 14-22L15-12Q22 0 14 9 6 16 0 17-6 16-14 9-22 0-15-12z" class="grey edge" />
          <path d="M-18 2Q-10-8 0-1 10-8 18 2 15 9 7 8L0 5-7 8Q-15 9-18 2z" class="dark" />
          <path d="M-13-6Q-7-10-2-5M13-6Q7-10 2-5" class="brow" />
          <path d="M-6 9Q0 3 6 9 5 15 0 16-5 15-6 9z" class="white" /><path d="M-3 8h6L0 11.500z" class="dark" />
          <path d="M-11-1L-3 2Q-4 6-7 5.5-11 5-11-1z" class="white" /><path d="M11-1L3 2Q4 6 7 5.5 11 5 11-1z" class="white" />
          <circle cx="-6.5" cy="2.8" r="1.7" class="dark" /><circle cx="6.5" cy="2.8" r="1.7" class="dark" />
          <template v-if="role === 'boss'"><path d="M-15-10Q-14-24 0-24T15-10Q0-16-15-10z" class="red edge" /><path d="M-15-10Q0-16 15-10L22-7Q8-13-8-9z" class="red edge" /><path d="M-2-15v-5h2.500q2 1.500 0 3H-2" class="shine" /></template>
          <path v-else-if="role === 'left'" d="M-13 8Q0 15 13 8L9 19 0 25-9 19z" class="violet edge" />
          <path v-else d="M3 14l11 4" class="straw" />
        </g>
      </template>

      <template v-else-if="id === 'team_wolves'">
        <circle cx="32" cy="17" r="15" class="blond" /><circle cx="26" cy="12" r="2.5" class="crater" /><circle cx="38" cy="8" r="1.8" class="crater" />
        <g v-for="[x, y, size, role] in TRIO" :key="role" :transform="`translate(${x} ${y}) scale(${size})`">
          <path d="M-14-24L-4-13H4L14-24 17-6 22 3 16 4 17 11 10 10 0 20-10 10-17 11-16 4-22 3-17-6z" :class="[WOLF[role], 'edge']" />
          <path d="M-12-18l5 6-6 3zM12-18l-5 6 6 3z" class="dark" />
          <path d="M-4-2L0-9 4-2 11 5 7 10 0 18-7 10-11 5z" class="white" />
          <path d="M-12-5L-3 0Q-5 4-8 3-12 2-12-5zM12-5L3 0Q5 4 8 3 12 2 12-5z" class="gold edge fine" /><circle cx="-7" cy="0" r="1.5" class="dark" /><circle cx="7" cy="0" r="1.5" class="dark" />
          <path d="M-3.5 5h7L0 9z" class="dark" /><path d="M-7 10Q0 14 7 10L4 15 0 18-4 15z" class="dark" /><path d="M-5 11.300l3 1-1.5 3zM5 11.300l-3 1 1.5 3z" class="white" />
          <path v-if="role === 'boss'" d="M7-9l4 14" class="scar" />
          <path v-else-if="role === 'left'" d="M-15-9L15-9 14-5H-14z" class="red edge" />
          <circle v-else cx="13" cy="-15" r="2.5" class="ring" />
        </g>
      </template>

      <template v-else>
        <path d="M2 40L-4 14 12 24 18 34zM62 40l6-26-16 10-6 10z" class="violet edge" />
        <path d="M14 26Q12 46 26 66M50 26Q52 46 38 66" class="neck-edge" /><path d="M14 26Q12 46 26 66M50 26Q52 46 38 66" class="neck" />
        <path d="M32 26V70" class="neck-edge wide" /><path d="M32 26V70" class="neck wide" /><path d="M28 48h8M28 54h8M28 60h8" class="scales" />
        <g v-for="[x, y, size, role] in HEADS" :key="role" :transform="`translate(${x} ${y}) scale(${size})`">
          <path v-if="role === 'boss'" d="M-6 14Q-20 24-13 40-10 36-8 35-6 42 0 46 6 42 8 35 10 36 13 40 20 24 6 14z" class="ginger edge" /><path v-if="role === 'boss'" d="M-4 15Q-11 24-7 32-5 30-4 29-3 35 0 39 3 35 4 29 5 30 7 32 11 24 4 15z" class="gold" />
          <path d="M-9-11Q-18-14-16-25-10-19-4-14zM9-11Q18-14 16-25 10-19 4-14z" class="blond edge" />
          <path d="M-14-4Q-14-15 0-15T14-4L11 6Q13 17 0 17T-11 6z" class="green edge" />
          <path d="M-14-2l-7-4 3 8 5 2zM14-2l7-4-3 8-5 2z" class="green edge" />
          <circle cx="-4" cy="7" r="1.5" class="dark" /><circle cx="4" cy="7" r="1.5" class="dark" />
          <path d="M-9 11Q0 15 9 11" class="line" /><path d="M-7 12l1.5 4 2-3zM7 12l-1.5 4-2-3z" class="white edge fine" />
          <path v-if="role === 'left'" d="M-13-7H13L12-3Q11 2 6.5 2T1-4H-1Q-2 2-6.5 2T-12-3z" class="dark" />
          <template v-else>
            <path d="M-11-7L-2-2Q-4 3-7 2-11 1-11-7zM11-7L2-2Q4 3 7 2 11 1 11-7z" class="gold edge fine" /><path d="M-6.5-3v3.500M6.5-3V.5" class="line" />
          </template>
          <path v-if="role === 'right'" d="M2 13v7q3 4 6 0l-1-7z" class="rose edge" />
        </g>
      </template>

      <template v-for="[x, y, size, way] in EYES[id] ?? []" :key="x">
        <g :transform="`translate(${x} ${y}) scale(${size * way} ${size})`">
          <path d="M-7-5L6 0Q6 7 0 7T-7-5z" class="white edge" /><circle cx="1.5" cy="2.5" r="2.4" class="dark" />
        </g>
      </template>
    </g>
  </svg>
</template>

<script setup lang="ts">
import type { RewardId } from "@polyglot/core/rewards";
import { useId } from "vue";

defineProps<{ id: RewardId }>();

const clip = useId();

const TILE: Record<RewardId, string> = {
  ninja_cat: "yellow",
  boxer_crab: "drop",
  boss_shark: "red",
  dj_gorilla: "mint",
  gamer_trex: "pink",
  skull_king: "tile",
  team_raccoons: "ginger",
  team_wolves: "violet",
  team_dragon: "red",
};

/** Narrowed, angry eyes: centre, size, and 1 for the left one, -1 for the right. */
const EYES: Partial<Record<RewardId, readonly (readonly [number, number, number, 1 | -1])[]>> = {
  ninja_cat: [[23, 38, 0.95, 1], [41, 38, 0.95, -1]],
  boxer_crab: [[24, 16, 0.95, 1], [40, 16, 0.95, -1]],
  dj_gorilla: [[24, 30, 0.8, 1], [40, 30, 0.8, -1]],
  gamer_trex: [[37, 17, 1.1, 1]],
};

type Role = "left" | "right" | "boss";
/** Drawn in this order, the leader in front: centre, size and who it is. */
const TRIO: readonly (readonly [number, number, number, Role])[] = [
  [15, 29, 0.72, "left"],
  [49, 29, 0.72, "right"],
  [32, 43, 1, "boss"],
];
const HEADS: readonly (readonly [number, number, number, Role])[] = [
  [14, 27, 0.72, "left"],
  [50, 27, 0.72, "right"],
  [32, 25, 0.95, "boss"],
];
const WOLF: Record<Role, string> = { left: "chestnut", right: "steel", boss: "graphite" };
</script>

<style scoped>
.rays { fill: var(--color-monster-eye); opacity: 0.16; }
.edge { stroke: var(--color-monster-pupil); stroke-width: 1.8; }
.edge.fine { stroke-width: 1; }
.line, .limb, .shine, .blade, .blade-edge, .hilt, .grip, .plaster, .chain, .chain-edge, .band, .band-edge, .brow, .straw, .scar, .ring, .neck, .neck-edge, .scales { fill: none; }
.line { stroke: var(--color-monster-pupil); stroke-width: 2.2; }
.line.thin { stroke-width: 1.6; }
.line.white-line { stroke: var(--color-monster-eye); }
.limb { stroke: var(--color-monster-pupil); stroke-width: 3; }
.limb.thick { stroke-width: 5; }
.shine { stroke: var(--color-monster-eye); stroke-width: 2; }
.blade-edge { stroke: var(--color-monster-pupil); stroke-width: 6; }
.blade { stroke: var(--color-monster-silver); stroke-width: 2.8; }
.hilt { stroke: var(--color-monster-pupil); stroke-width: 8; }
.grip { stroke: var(--color-monster-red); stroke-width: 4; }
.plaster { stroke: var(--color-monster-blond); stroke-width: 3; }
.chain-edge { stroke: var(--color-monster-pupil); stroke-width: 6; }
.chain { stroke: var(--color-monster-gold); stroke-width: 3.6; stroke-dasharray: 0.1 4.4; }
.band-edge { stroke: var(--color-monster-pupil); stroke-width: 7; }
.band { stroke: var(--color-monster-gold); stroke-width: 3.6; }
.band.violet-line { stroke: var(--color-monster-violet); }
.brow { stroke: var(--color-monster-eye); stroke-width: 2.6; }
.straw { stroke: var(--color-monster-blond); stroke-width: 1.8; }
.scar { stroke: var(--color-monster-red); stroke-width: 1.8; }
.ring { stroke: var(--color-monster-gold); stroke-width: 1.8; }
.neck-edge { stroke: var(--color-monster-pupil); stroke-width: 13.6; }
.neck { stroke: var(--color-monster-green); stroke-width: 10; }
.neck-edge.wide { stroke-width: 19.6; }
.neck.wide { stroke-width: 16; }
.scales { stroke: var(--color-monster-blond); stroke-width: 3; }
.crater { fill: var(--color-monster-pupil); opacity: 0.15; }
.white { fill: var(--color-monster-eye); }
.dark { fill: var(--color-monster-pupil); }
.steel { fill: color-mix(in srgb, var(--color-monster-graphite) 60%, var(--color-monster-drop)); }
.grey { fill: color-mix(in srgb, var(--color-monster-graphite) 55%, var(--color-monster-silver)); }
.tan { fill: color-mix(in srgb, var(--color-monster-chestnut) 45%, var(--color-monster-blond)); }
.graphite { fill: var(--color-monster-graphite); }
.silver { fill: var(--color-monster-silver); }
.gold { fill: var(--color-monster-gold); }
.drop { fill: var(--color-monster-drop); }
.red { fill: var(--color-monster-red); }
.rose { fill: var(--color-monster-rose); }
.ginger { fill: var(--color-monster-ginger); }
.green { fill: var(--color-monster-green); }
.violet { fill: var(--color-monster-violet); }
.blond { fill: var(--color-monster-blond); }
.chestnut { fill: var(--color-monster-chestnut); }
</style>
