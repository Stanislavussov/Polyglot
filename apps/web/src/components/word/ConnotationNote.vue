<template>
  <!-- How the word lands (register, a risky shade): advice about the word, not an error, so it reads as a note of the
       card and only its icon keeps the warning colour. -->
  <p v-if="note" class="flex items-start gap-2 text-base text-ink-muted">
    <CircleAlert class="mt-1 size-4 shrink-0 text-warning-fg" aria-hidden="true" />
    <span class="min-w-0"><StreamText v-if="stream" :text="note" /><template v-else>{{ note }}</template></span>
  </p>
</template>

<script setup lang="ts">
import { CircleAlert } from "lucide-vue-next";
import StreamText from "../StreamText.vue";

defineProps<{ note: string | null; stream?: boolean }>();
</script>
