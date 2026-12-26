<template>
  <!-- An empty ring reads as a radio button and a filled disc as a button, and people press them: here it is only a list. -->
  <span class="grid h-[1lh] w-6 shrink-0 place-items-center self-start" aria-hidden="true">
    <Check v-if="done" class="size-5 text-primary" />
    <slot v-else><span class="size-1.5 rounded-full bg-control-line" /></slot>
  </span>
</template>

<script setup lang="ts">
import { Check } from "lucide-vue-next";

/** The slot: what stands in place of the dot, such as the number of a step. */
defineProps<{ done: boolean }>();
</script>
