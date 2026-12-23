<template>
  <!-- A way out for a grown-up: a quick tap, which a child makes all the time, only shows how it works. -->
  <button
    type="button"
    class="hold relative grid size-12 shrink-0 place-items-center rounded-full bg-surface text-ink-muted"
    :aria-label="label"
    :title="label"
    @pointerdown="press"
    @pointerup="release"
    @pointerleave="release"
    @pointercancel="release"
    @keydown.enter.space.prevent="onKey"
    @keyup.enter.space="release"
    @blur="release"
    @contextmenu.prevent
  >
    <svg viewBox="0 0 48 48" class="absolute inset-0 -rotate-90" aria-hidden="true">
      <circle cx="24" cy="24" r="21" fill="none" stroke="currentColor" stroke-width="4" pathLength="1" :class="['ring', { held }]" :style="{ '--hold': `${HOLD_MS}ms` }" />
    </svg>
    <X class="size-5" aria-hidden="true" />
  </button>
</template>

<script setup lang="ts">
import { X } from "lucide-vue-next";
import { onBeforeUnmount, ref } from "vue";

defineProps<{ label: string }>();
const emit = defineEmits<{ held: []; short: [] }>();

const HOLD_MS = 2000;
const held = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;

function press(): void {
  clearTimeout(timer);
  held.value = true;
  timer = setTimeout(() => {
    held.value = false;
    emit("held");
  }, HOLD_MS);
}

function onKey(event: KeyboardEvent): void {
  if (!event.repeat) press();
}

function release(): void {
  if (!held.value) return;
  held.value = false;
  clearTimeout(timer);
  emit("short");
}

onBeforeUnmount(() => clearTimeout(timer));
</script>

<style scoped>
.hold {
  touch-action: none;
  -webkit-touch-callout: none;
  user-select: none;
}
.ring {
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  opacity: 0;
}
/* The ring is the timer itself, so it runs under reduced motion too. */
.ring.held {
  opacity: 1;
  stroke-dashoffset: 0;
  transition: stroke-dashoffset var(--hold) linear !important;
}
</style>
