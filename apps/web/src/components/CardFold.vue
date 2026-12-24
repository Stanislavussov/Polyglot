<template>
  <!-- The one expandable row of a word card. The browser's own disclosure: the row stays where it is and what it opens
       appears under it at once. The earlier hand-made one glided the card's height open and shut, and the card itself
       seemed to move. -->
  <details :class="{ 'rounded-2xl bg-surface-muted': !plain }" :open="open" @toggle="open = ($event.target as HTMLDetailsElement).open">
    <summary
      class="state-layer flex min-h-12 cursor-pointer list-none items-center gap-3 text-base font-medium aria-disabled:pointer-events-none aria-disabled:opacity-60 [&::-webkit-details-marker]:hidden"
      :class="plain ? '-mx-2 rounded-xl px-2' : 'rounded-2xl px-4'"
      :aria-disabled="disabled || undefined"
      @click="onClick"
    >
      <component :is="icon" v-if="icon" class="size-5 shrink-0 text-ink-muted" aria-hidden="true" />
      <span class="min-w-0 flex-1 py-2">{{ label }}</span>
      <PaidBadge v-if="locked" />
      <ChevronDown v-else class="size-5 shrink-0 text-ink-muted transition-transform" :class="{ 'rotate-180': open }" aria-hidden="true" />
    </summary>
    <div :class="plain ? 'pb-1 pt-1' : 'px-4 pb-4 pt-1'"><slot /></div>
  </details>
</template>

<script setup lang="ts">
import { ChevronDown } from "lucide-vue-next";
import type { Component } from "vue";
import PaidBadge from "./PaidBadge.vue";

// `plain`: the row already sits on a tonal panel, so it draws no panel of its own.
// `disabled`: the place is held while the card streams in, before there is anything to show under it.
// `locked`: not in the learner's plan; the row stays shut and says it was pressed.
const props = defineProps<{ label: string; icon?: Component; plain?: boolean; disabled?: boolean; locked?: boolean }>();
const emit = defineEmits<{ locked: [] }>();
const open = defineModel<boolean>("open", { default: false });

function onClick(event: MouseEvent): void {
  if (!props.disabled && !props.locked) return;
  event.preventDefault();
  if (!props.disabled) emit("locked");
}
</script>
