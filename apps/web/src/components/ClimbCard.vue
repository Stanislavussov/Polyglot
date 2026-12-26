<template>
  <!-- The first card of every screen of the Ascent: the way up, and with it the one thing to do now. -->
  <article class="card climb-card !p-0">
    <div class="climb-view relative overflow-hidden">
      <ShortPicture v-if="short" :route="short" :night="night" class="size-full" />
      <ClimbPicture v-else :plan="plan" :night="night" :climbers="climbers" class="size-full" />
      <slot name="over" />
    </div>
    <div class="climb-body min-w-0 p-4 sm:p-6"><slot /></div>
  </article>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { Climber } from "../lib/climb-together";
import type { PathPlan, ShortRoute } from "../lib/types";
import ClimbPicture from "./ClimbPicture.vue";
import ShortPicture from "./ShortPicture.vue";

/** `route`: a short route not begun yet; the one under way comes with the plan. */
const props = defineProps<{ plan?: PathPlan | null; route?: Omit<ShortRoute, "practised">; night?: boolean; climbers?: Climber[] }>();
const short = computed(() => props.route ?? props.plan?.short);
</script>

<style scoped>
.climb-view {
  aspect-ratio: 2 / 1;
  width: 100%;
  max-height: 15rem;
  border-radius: 1.75rem 1.75rem 0 0;
}
.sheet .climb-view {
  max-height: 12rem;
  border-radius: 1.75rem;
}
/* A low screen gives the picture a strip, so that what to do is seen first. */
@media (max-height: 640px) {
  .climb-view {
    aspect-ratio: auto;
    height: 6rem;
  }
}
/* Side by side only where both have room: not in a sheet, nor beside the menu of a tablet held upright. A container query
   would do, but in some browsers a container also holds the fixed `.page-action` inside itself. */
@media (min-width: 1024px) {
  .climb-card:not(.sheet *) {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }
  .climb-card:not(.sheet *) .climb-view {
    order: 1;
    aspect-ratio: auto;
    height: auto;
    min-height: 20rem;
    max-height: none;
    border-radius: 0 1.75rem 1.75rem 0;
  }
  .climb-card:not(.sheet *) .climb-body {
    padding-block: 2rem;
  }
}
</style>
