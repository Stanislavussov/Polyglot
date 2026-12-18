<template>
  <!-- One row of the translations group, held until the first word lands, at the height of the row that replaces it:
       the language's shape, and the wait phrase where the word will be. The monster joins it only when the card has no
       emoji place beside its word to wait in (a sentence). -->
  <MonsterThinking :label="label" :figure="monster" :mood="mood" data-placeholder>
    <div class="flex h-9 items-center gap-2" aria-hidden="true">
      <div class="skeleton-on-muted size-5 rounded-md" />
      <div class="skeleton-on-muted h-3.5 w-20 rounded-full" />
    </div>
  </MonsterThinking>
</template>

<script setup lang="ts">
import type { MonsterMood } from "../lib/monster-moods";
import MonsterThinking from "./MonsterThinking.vue";

defineProps<{ label: string; monster: boolean; mood: MonsterMood }>();
</script>
