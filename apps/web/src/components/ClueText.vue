<template>
  <span class="block min-w-0 space-y-1">
    <span :lang="clue.lang" class="block break-words text-base font-medium">{{ clue.text }}</span>
    <span v-if="translated" :lang="into" class="block break-words text-sm text-ink-muted">{{ clue.translation }}</span>
  </span>
</template>

<script setup lang="ts">
import type { SaidClue } from "../client/lock-game";

defineProps<{ clue: SaidClue; into: string; translated: boolean }>();
</script>
