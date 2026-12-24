<template>
  <!-- One reward, the same in both themes. Its name stands beside it. -->
  <svg viewBox="0 0 48 48" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">
    <template v-if="id === 'cup'">
      <path d="M13 10H6c0 9 3 13 9 13M35 10h7c0 9-3 13-9 13" class="line" />
      <path d="M12 6h24v13c0 8-5 13-12 13s-12-5-12-13z" class="gold edge" />
      <path d="M21 32h6v6h-6zM15 38h18v5H15z" class="gold edge" />
      <path d="M17 11v8c0 3 1 5 3 7" class="shine" />
    </template>
    <template v-else-if="id === 'diamond'">
      <path d="M13 8h22l9 12-20 22L4 20z" class="drop edge" />
      <path d="M4 20h40M13 8l4 12 7 22 7-22 4-12M17 20l7-12 7 12" class="line thin" />
    </template>
    <template v-else-if="id === 'crown'">
      <path d="M8 38L4 13l11 9 9-15 9 15 11-9-4 25z" class="gold edge" />
      <path d="M9 32h30" class="line thin" />
      <circle cx="24" cy="25" r="3" class="red" /><circle cx="15" cy="27" r="2" class="drop" /><circle cx="33" cy="27" r="2" class="drop" />
    </template>
    <template v-else-if="id.startsWith('team_')">
      <path d="M14 4h8l4 14h-7zM34 4h-8l-4 14h7z" class="red edge" />
      <circle cx="24" cy="30" r="13.5" :class="[METAL[id], 'edge']" />
      <!-- Three heads: this one was earned together. -->
      <circle cx="24" cy="26" r="3" class="dark" /><circle cx="17.5" cy="28" r="2.4" class="dark" /><circle cx="30.5" cy="28" r="2.4" class="dark" />
      <path d="M14.5 35c1-4 4-4 5-2 1-4 8-4 9 0 1-2 4-2 5 2-5 3-14 3-19 0z" class="dark" />
    </template>
    <template v-else>
      <path d="M24 4l6 12.5 13.7 1.9-10 9.6 2.400 13.7L24 35.200 11.9 41.7 14.300 28 4.300 18.400 18 16.5z" :class="[METAL[id], 'edge']" />
      <path d="M22.5 13l-2.7 6-6 1" class="shine" />
    </template>
  </svg>
</template>

<script setup lang="ts">
import type { RewardId } from "@polyglot/core/rewards";

defineProps<{ id: RewardId }>();

const METAL: Partial<Record<RewardId, string>> = {
  bronze_star: "bronze",
  silver_star: "silver",
  gold_star: "gold",
  team_bronze: "bronze",
  team_silver: "silver",
  team_gold: "gold",
};
</script>

<style scoped>
.edge { stroke: var(--color-monster-pupil); stroke-width: 1.6; }
.line { fill: none; stroke: var(--color-monster-gold); stroke-width: 3.2; }
.line.thin { stroke: var(--color-monster-pupil); stroke-width: 1.3; }
.shine { fill: none; stroke: var(--color-monster-eye); stroke-width: 2.2; }
.bronze { fill: var(--color-monster-ginger); }
.silver { fill: var(--color-monster-silver); }
.gold { fill: var(--color-monster-gold); }
.drop { fill: var(--color-monster-drop); }
.red { fill: var(--color-monster-red); }
.dark { fill: var(--color-monster-pupil); }
</style>
