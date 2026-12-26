<template>
  <!-- A near hill in front of the big ridge: a stone for every day, a hut on top, a light where the learner stands. The day
       done lights the hut; the sky is the learner's own (`lib/sky.ts`). Everything it says stands in words beside it. -->
  <div :class="['picture climb', sky.light, sky.season]" aria-hidden="true">
    <svg class="absolute inset-0 size-full overflow-visible" viewBox="0 0 320 160" preserveAspectRatio="xMidYMax meet">
      <ClimbSky :light="sky.light" :dawn="[66, 66]" :dusk="[76, 66]" />
      <path d="M-400 120L-120 92L-30 104L40 58L70 78L126 26L158 62L196 38L236 84L300 60L360 92L480 74L760 112V400H-400z" class="far" />
      <path v-if="snow" :d="snow" class="snow" />
      <path d="M-400 146L-60 134L10 122L80 128L140 98L190 112L240 84L300 98L380 80L520 108L760 122V400H-400z" class="mid" />
      <path d="M-400 156L-60 150L22 140C96 116 150 108 238 65L250 57H278C300 74 340 104 420 128L760 144V400H-400z" class="near" />
      <path d="M278 57C300 74 340 104 420 128L760 144V400H330C300 250 268 140 278 57z" class="shade" />
      <path :d="ROUTE" class="route" />
      <path v-if="route.over || route.day > 1" :d="walk.passed" class="route passed" />
      <circle v-for="{ at, walked } in walk.stones.slice(0, -1)" :key="at.join()" :cx="at[0]" :cy="at[1]" :r="route.days > 14 ? 1.9 : 3" :class="['mark', walked && 'passed']" />
      <g transform="translate(264 57)">
        <path d="M-9 0V-10H9V0z" class="wall" /><path d="M-13-9L0-20L13-9z" class="roof" />
        <path d="M-3 0V-6.5H3V0z" class="window" :class="{ lit: camp || route.over }" />
      </g>
      <g v-if="!route.over" :transform="`translate(${walk.here.join(' ')})`"><circle r="9" class="halo" /><circle r="4.6" class="you" /></g>
    </svg>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { routeDays, routeTo } from "../lib/short-route";
import { snowOn } from "../lib/sky";
import type { ShortRoute } from "../lib/types";
import { useSky } from "../vue/sky";
import ClimbSky from "./ClimbSky.vue";

const props = defineProps<{ route: Omit<ShortRoute, "practised">; camp?: boolean }>();

const TOPS = [[40, 58, 0.66, 0.67], [126, 26, 0.93, 1.12], [196, 38, 0.63, 1.15], [300, 60, 0.37, 0.53]] as const;
const ROUTE = routeTo(1);
const sky = useSky();
const snow = computed(() => snowOn(TOPS, sky.value.season));
const walk = computed(() => routeDays(props.route));
</script>

<style scoped src="../styles/picture.css"></style>
<style scoped src="../styles/climb.css"></style>
<style scoped>
.wall {
  fill: color-mix(in srgb, var(--clay) 72%, var(--ink));
}
.roof {
  fill: var(--slate);
  stroke: var(--light);
  stroke-width: 1;
  stroke-linejoin: round;
}
.window {
  fill: var(--ink);
}
.window.lit {
  fill: var(--gold);
}
</style>
