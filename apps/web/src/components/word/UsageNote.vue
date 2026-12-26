<template>
  <!-- The one note on a translation: how the word lands (register, shade, a risk in using it). Advice about the word, not
       an error, so it reads as a note of the card and only its icon carries a colour. -->
  <p v-if="note" class="flex items-start gap-2 text-sm text-ink-muted">
    <CircleAlert class="mt-0.5 size-4 shrink-0 text-warning-fg" aria-hidden="true" />
    <span class="min-w-0">{{ note }}</span>
  </p>
</template>

<script setup lang="ts">
import { CircleAlert } from "lucide-vue-next";

defineProps<{ note: string | null }>();
</script>
