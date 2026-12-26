<template>
  <!-- What stands over the pictures of the Ascent: the sun, low at `dawn` and `dusk`, or the moon with its stars. -->
  <g :class="light">
    <template v-if="light === 'night'">
      <path d="M66 24A17 17 0 1 0 80 48A14 14 0 0 1 66 24z" class="moon" />
      <g class="stars"><circle v-for="[x, y] in STARS" :key="x" :cx="x" :cy="y" r="1.1" /></g>
    </template>
    <circle v-else :cx="sun[0]" :cy="sun[1]" r="15" class="sun" />
  </g>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { Point } from "../lib/climb";
import type { Light } from "../lib/sky";

/** Where the sun half hides behind the ridge of this picture. */
const props = defineProps<{ light: Light; dawn: Point; dusk: Point }>();

const HIGH: Point = [62, 40];
const STARS = [[24, 22], [98, 16], [126, 12], [164, 12], [206, 24], [238, 8], [304, 14]] as const;

const sun = computed(() => (props.light === "dawn" ? props.dawn : props.light === "dusk" ? props.dusk : HIGH));
</script>

<style scoped>
.sun {
  fill: var(--gold);
}
.dusk .sun {
  fill: color-mix(in srgb, var(--color-monster-ginger) 45%, var(--gold));
}
.moon {
  fill: var(--paper);
}
.stars {
  fill: var(--light);
  opacity: 0.7;
}
</style>
