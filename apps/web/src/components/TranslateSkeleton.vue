<template>
  <!-- The translate card's own shape, block for block — language row, word, the group of translations, note, then the details —
       so the real card lands in place instead of pushing the page around. The monster dances by the word. -->
  <div class="card space-y-5" aria-busy="true">
    <div class="space-y-3">
      <div class="flex min-h-9 items-center justify-between gap-2" aria-hidden="true">
        <div class="flex items-center gap-2.5">
          <div class="skeleton h-7 w-28 rounded-full" />
          <div class="skeleton size-6 rounded-full" />
        </div>
        <div class="flex items-center gap-2">
          <div class="skeleton h-9 w-9 rounded-full sm:w-24" />
          <div class="skeleton h-9 w-9 rounded-full sm:w-28" />
        </div>
      </div>
      <div class="flex items-center gap-3" aria-hidden="true">
        <div class="skeleton size-9 shrink-0 rounded-xl" />
        <div class="skeleton h-8 w-2/5 max-w-48 rounded-lg" />
      </div>
      <MonsterThinking :label="label" />
      <div class="space-y-4 rounded-xl bg-surface-muted px-4 py-3" aria-hidden="true">
        <div v-for="row in ROWS" :key="row" class="space-y-2">
          <div class="skeleton-on-muted h-3.5 w-20 rounded" />
          <div class="skeleton-on-muted h-7 w-1/2 max-w-56 rounded-lg" />
          <div class="flex flex-wrap gap-2">
            <div v-for="width in CHIPS" :key="width" class="skeleton-on-muted h-8 rounded-xl" :class="width" />
          </div>
        </div>
      </div>
    </div>
    <div class="space-y-2" aria-hidden="true">
      <div class="skeleton h-3.5 w-full rounded" />
      <div class="skeleton h-3.5 w-3/4 rounded" />
    </div>
    <div class="space-y-2 border-t border-line pt-4" aria-hidden="true">
      <div class="skeleton h-3.5 w-24 rounded" />
      <div class="skeleton h-7 w-1/2 max-w-56 rounded-lg" />
      <div class="space-y-2 border-l-4 border-line pl-3 pt-1">
        <div class="skeleton h-3.5 w-5/6 rounded" />
        <div class="skeleton h-3.5 w-2/3 rounded" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import MonsterThinking from "./MonsterThinking.vue";

defineProps<{ label: string }>();

const CHIPS = ["w-16", "w-20", "w-14"];
// Two languages: most learners study one and read in another.
const ROWS = [1, 2];
</script>

