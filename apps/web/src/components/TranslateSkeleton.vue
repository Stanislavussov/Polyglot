<template>
  <!-- The first moments of the translate card, block for block — language, word, the translation's place, the monster —
       so the card that streams in replaces it without a jump. Kept to a handful of shapes on purpose. -->
  <div class="card space-y-5" aria-busy="true">
    <div class="space-y-3" aria-hidden="true">
      <div class="flex h-9 items-center"><div class="skeleton h-4 w-24 rounded" /></div>
      <div class="skeleton h-7 w-2/5 max-w-48 rounded-lg" />
      <TranslationPlaceholder />
    </div>
    <MonsterThinking :label="label" />
  </div>
</template>

<script setup lang="ts">
import MonsterThinking from "./MonsterThinking.vue";
import TranslationPlaceholder from "./TranslationPlaceholder.vue";

defineProps<{ label: string }>();
</script>
