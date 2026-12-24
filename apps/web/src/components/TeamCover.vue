<template>
  <!-- The cover a team has earned for its shared dictionary: a meadow, then a castle in the clouds, then space. -->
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
          <rect width="400" height="120" class="dusk" />
          <path d="M285 92V48h11v9h8v-9h8v9h8V30h14v27h8v-9h8v9h8v-9h11v44z" class="white" />
          <path d="M283 48l7.5-13 7.5 13zM319 30l8-15 8 15zM356 48l7.5-13 7.5 13z" class="red" />
          <path d="M320 92V78a7 7 0 0 1 14 0v14z" class="violet" />
          <path d="M0 120V98q18-16 40-6 18-16 44-2 24-14 48 2 28-14 54 0 26-16 52-2 26-14 50 0 28-12 52 2 30-14 60 4v24z" class="white" />
        </g>
        <g v-else>
          <rect width="400" height="120" class="sky" />
          <circle cx="335" cy="30" r="14" class="gold" />
          <path d="M60 36q4-11 16-8 10-10 20 2 12-1 12 10H58q-4-3 2-4zM210 24q3-8 12-6 8-8 15 2 9-1 9 7h-38q-2-2 2-3z" class="white" />
          <path d="M0 120V88q90-28 190-6 110-24 210 0v38z" class="green" />
          <g v-for="[x, y] in FLOWERS" :key="x"><circle :cx="x" :cy="y" r="4.2" class="white" /><circle :cx="x" :cy="y" r="1.8" class="gold" /></g>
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
const FLOWERS = [[34, 102], [82, 96], [132, 106], [268, 104], [318, 96], [370, 104]] as const;
</script>

<style scoped>
.sky { fill: var(--color-monster-drop); }
.dusk { fill: var(--color-monster-rose); }
.night { fill: var(--color-monster-tile); }
.white { fill: var(--color-monster-eye); }
.gold { fill: var(--color-monster-gold); }
.green { fill: var(--color-monster-green); }
.violet { fill: var(--color-monster-violet); }
.red { fill: var(--color-monster-red); }
.ring { fill: none; stroke: var(--color-monster-rose); stroke-width: 3; }
.crater { fill: var(--color-monster-tile); opacity: 0.25; }
</style>
