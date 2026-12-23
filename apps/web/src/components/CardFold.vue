<template>
  <!-- The one expandable row of a word card. The browser's own disclosure: the row stays where it is and what it opens
       appears under it at once. The earlier hand-made one glided the card's height open and shut, and the card itself
       seemed to move. -->
  <details :open="open" @toggle="open = ($event.target as HTMLDetailsElement).open">
    <summary
      class="state-layer flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-2xl px-4 text-base font-medium aria-disabled:pointer-events-none aria-disabled:opacity-60 [&::-webkit-details-marker]:hidden"
      :class="raised ? 'bg-surface' : 'bg-secondary text-secondary-fg'"
      :aria-disabled="disabled || undefined"
      @click="disabled && $event.preventDefault()"
    >
      <component :is="icon" v-if="icon" class="size-5 shrink-0" aria-hidden="true" />
      <span class="min-w-0 flex-1 py-2">{{ label }}</span>
      <ChevronDown class="size-5 shrink-0 transition-transform" :class="{ 'rotate-180': open }" aria-hidden="true" />
    </summary>
    <div class="pb-1 pt-4"><slot /></div>
  </details>
</template>

<script setup lang="ts">
import { ChevronDown } from "lucide-vue-next";
import type { Component } from "vue";

// The row is filled like a button, so it reads as something to press; what it opens is plain text under it.
// `raised`: the row sits on a muted panel or on the page, where a button's own fill fades on light.
// `disabled`: the place is held while the card streams in, before there is anything to show under it.
defineProps<{ label: string; icon?: Component; disabled?: boolean; raised?: boolean }>();
const open = defineModel<boolean>("open", { default: false });
</script>
