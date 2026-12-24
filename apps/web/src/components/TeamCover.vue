<template>
  <!-- The cover a team has earned for its shared dictionary: a city at night, then a volcano, then space. -->
  <figure>
    <div class="relative h-28 overflow-hidden rounded-2xl sm:h-32">
      <svg viewBox="0 0 400 120" preserveAspectRatio="xMidYMax slice" class="absolute inset-0 size-full" aria-hidden="true">
        <g v-if="days >= 30">
          <rect width="400" height="120" class="night" />
          <circle v-for="[x, y, r] in STARS" :key="`${x}-${y}`" :cx="x" :cy="y" :r="r" class="white" />
          <circle cx="325" cy="34" r="17" class="gold" />
          <ellipse cx="325" cy="34" rx="29" ry="6" transform="rotate(-16 325 34)" class="ring" />
          <path d="M0 120V101Q200 78 400 101v19z" class="violet" />
          <ellipse cx="70" cy="106" rx="16" ry="4" class="crater" /><ellipse cx="335" cy="108" rx="21" ry="5" class="crater" />
        </g>
        <g v-else-if="days >= 14">
          <rect width="400" height="120" class="ember" />
          <!-- To the side: the members' monsters stand in the middle. -->
          <path d="M262 0q18 20 34 24h20q8-14 38-24z" class="smoke" />
          <path d="M0 120V98l58-30 44 24 60-22 48 20 80-62h32l78 66v26z" class="rock" />
          <path d="M290 28h32l10 9q-6 14-11 4-5 26-12 6-5 34-12 4-7 16-12-6-4 6-8-6z" class="lava" />
          <path d="M288 23l-11-12M306 18V4M324 23l12-13" class="spark" />
        </g>
        <g v-else>
          <rect width="400" height="120" class="violet" />
          <circle cx="325" cy="34" r="18" class="gold" />
          <path d="M0 120V70h34V48h36v30h22V34h40v40h26V56h34v22h28V28h38v44h30V54h36v20h28V44h30v76z" class="night" />
          <path v-for="[x, y] in WINDOWS" :key="`${x}-${y}`" :d="`M${x} ${y}h5v7h-5z`" class="gold" />
        </g>
      </svg>
      <div class="absolute inset-x-3 bottom-2 flex items-end justify-center">
        <slot />
      </div>
    </div>
    <figcaption class="mt-2 text-sm text-ink-muted">{{ t("web.rewards.cover", { n: days }) }}</figcaption>
  </figure>
</template>

<script setup lang="ts">
import { t } from "../lib/i18n";

defineProps<{ days: number }>();

const STARS = [
  [22, 22, 1.4], [58, 52, 1], [92, 16, 1.8], [128, 44, 1], [160, 20, 1.3], [198, 56, 1.6], [226, 14, 1],
  [262, 40, 1.8], [288, 70, 1], [368, 66, 1.5], [386, 18, 1.2], [40, 80, 1.2],
] as const;
const WINDOWS = [
  [42, 56], [54, 56], [42, 70], [100, 42], [114, 42], [100, 58], [114, 74], [166, 64], [178, 78],
  [228, 36], [242, 36], [242, 52], [228, 68], [290, 62], [304, 62], [290, 78], [360, 52], [360, 68],
] as const;
</script>

<style scoped>
.night { fill: var(--color-monster-tile); }
.white { fill: var(--color-monster-eye); }
.gold { fill: var(--color-monster-gold); }
.violet { fill: color-mix(in srgb, var(--color-monster-violet) 45%, var(--color-monster-tile)); }
.ember { fill: color-mix(in srgb, var(--color-monster-red) 45%, var(--color-monster-tile)); }
.rock { fill: color-mix(in srgb, var(--color-monster-chestnut) 45%, var(--color-monster-tile)); }
.lava { fill: color-mix(in srgb, var(--color-monster-yellow) 70%, var(--color-monster-tile)); }
.smoke { fill: var(--color-monster-tile); opacity: 0.35; }
.spark { fill: none; stroke: var(--color-monster-gold); stroke-width: 4; stroke-linecap: round; }
.ring { fill: none; stroke: var(--color-monster-rose); stroke-width: 3; }
.crater { fill: var(--color-monster-tile); opacity: 0.25; }
</style>
