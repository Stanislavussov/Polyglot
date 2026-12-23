<template>
  <!-- Where the monster lives: a day in the light theme, a night in the dark one, by the scene-* tokens alone. -->
  <div class="scene pointer-events-none absolute inset-0" aria-hidden="true">
    <!-- Drawn to the stage's height and wider than any screen, so a wide stage shows more of it, not a bigger one. -->
    <svg class="absolute inset-x-0 top-0 h-full w-full overflow-visible" viewBox="0 0 400 480" preserveAspectRatio="xMaxYMin meet">
      <g v-for="copy in 4" :key="copy" :transform="`translate(${(1 - copy) * 400} 0)`">
        <circle v-for="[x, y, r] in STARS" :key="x" :cx="x" :cy="y" :r="r" fill="var(--color-scene-star)" opacity="0.7" />
        <g fill="var(--color-scene-cloud)">
          <path d="M36 214a15 15 0 0 1 14-20 21 21 0 0 1 39-5 16 16 0 0 1 22 25z" opacity="0.4" />
          <path d="M226 262a11 11 0 0 1 11-14 16 16 0 0 1 30-3 12 12 0 0 1 15 17z" opacity="0.3" />
        </g>
      </g>
      <circle cx="332" cy="150" r="52" fill="var(--color-scene-light)" opacity="0.22" />
      <circle cx="332" cy="150" r="32" fill="var(--color-scene-light)" />
    </svg>
    <svg class="absolute inset-x-0 bottom-0 h-1/2 w-full overflow-visible" viewBox="0 0 400 200" preserveAspectRatio="xMidYMax meet">
      <path d="M-620 200V84Q-510 40-400 84T-180 84T40 84T260 84T480 84T700 84T920 84T1140 84V200z" fill="var(--color-scene-far)" />
      <path d="M-680 200V124Q-570 88-460 124T-240 124T-20 124T200 124T420 124T640 124T860 124T1080 124V200z" fill="var(--color-scene-mid)" />
      <path v-for="[x, y, s] in TREES" :key="x" :transform="`translate(${x} ${y}) scale(${s})`" d="M0-46 13-24H7L18-4H3V4h-6v-8h-15L-7-24h-6z" fill="var(--color-scene-tree)" />
      <path d="M-700 200V160Q-450 138-200 158T300 156T800 156T1300 156V200z" fill="var(--color-scene-near)" />
    </svg>
  </div>
</template>

<script setup lang="ts">
const STARS = [
  [24, 42, 1.6],
  [66, 116, 1.1],
  [104, 30, 1.2],
  [148, 84, 1.8],
  [196, 40, 1.1],
  [222, 138, 1.4],
  [262, 66, 1.7],
  [306, 28, 1.1],
  [372, 70, 1.6],
  [180, 196, 1.1],
  [385, 230, 1.3],
] as const;
const TREES = [
  [-250, 152, 1.1],
  [-216, 156, 0.8],
  [-90, 152, 0.9],
  [28, 146, 1.05],
  [58, 154, 0.75],
  [336, 148, 1.15],
  [372, 154, 0.8],
  [490, 152, 1],
  [610, 154, 0.8],
  [646, 152, 1.1],
] as const;
</script>

<style scoped>
.scene {
  background: linear-gradient(var(--color-scene-sky-top), var(--color-scene-sky-low) 78%);
}
</style>
