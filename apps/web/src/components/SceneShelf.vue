<template>
  <!-- Things alike, one of them the learner's: those that what they told is not true of fade out. -->
  <div>
    <div class="flex items-center gap-3">
      <BackpackIcon class="h-14 w-12 shrink-0" :color="own.color" :size="own.size" />
      <p class="min-w-0 text-base"><b class="block">{{ shelf.yours }}</b>{{ own.label }}. {{ own.inside }}.</p>
    </div>
    <ul class="mt-3 grid grid-cols-6 gap-1 border-t border-line pt-3" aria-live="polite">
      <li v-for="(thing, index) in shelf.things" :key="index" class="flex justify-center">
        <BackpackIcon :class="['h-14 w-12 transition-opacity duration-700 motion-reduce:transition-none', !left.includes(index) && 'opacity-20 grayscale']" :color="thing.color" :size="thing.size" />
        <span class="sr-only">{{ thing.label }}<template v-if="!left.includes(index)"> – {{ shelf.gone }}</template></span>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { SceneShelf } from "../lib/types";
import BackpackIcon from "./BackpackIcon.vue";

const props = defineProps<{ shelf: SceneShelf; mine: number; left: number[] }>();
const own = computed(() => props.shelf.things[props.mine] ?? { color: "", size: "", label: "", inside: "" });
</script>
