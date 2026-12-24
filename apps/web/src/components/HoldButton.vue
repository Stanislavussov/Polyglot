<template>
  <!-- A way out for a grown-up: a quick tap, which a child makes all the time, only shows how it works.
       touchstart is prevented so that the phone does not take a long press for a gesture of its own and cancel it. -->
  <button
    type="button"
    class="hold relative grid size-12 shrink-0 place-items-center rounded-full bg-surface text-ink-muted"
    :aria-label="label"
    :title="label"
    @touchstart.prevent
    @pointerdown="onPointer"
    @pointerup="release($event.pointerId)"
    @pointercancel="release($event.pointerId)"
    @keydown.enter.space.prevent="press('key')"
    @keyup.enter.space="release('key')"
    @blur="release('key')"
    @contextmenu.prevent
  >
    <X class="size-5" aria-hidden="true" />
  </button>
  <!-- In the middle of the screen: on the button itself the finger would cover it. -->
  <div v-if="left !== null" class="countdown" role="status">
    <span class="relative grid size-32 place-items-center" aria-hidden="true">
      <svg viewBox="0 0 48 48" class="absolute inset-0 -rotate-90">
        <circle cx="24" cy="24" r="21" fill="none" stroke="currentColor" stroke-width="4" pathLength="1" class="ring" :style="{ '--hold': `${HOLD_SECONDS}s` }" />
      </svg>
      <span class="text-3xl font-bold tabular-nums">{{ left }}</span>
    </span>
    <span class="text-base font-semibold">{{ label }}</span>
  </div>
</template>

<script setup lang="ts">
import { X } from "lucide-vue-next";
import { useHold } from "../lib/use-hold";

defineProps<{ label: string }>();
const emit = defineEmits<{ held: []; short: [] }>();

const HOLD_SECONDS = 2;
const { left, press, release } = useHold({ seconds: HOLD_SECONDS, held: () => emit("held"), short: () => emit("short") });

function onPointer(event: PointerEvent): void {
  if (event.button !== 0) return;
  // A finger rolls while it holds: the press stays the button's until it is lifted, wherever it slides.
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  press(event.pointerId);
}
</script>

<style scoped>
.hold {
  touch-action: none;
  -webkit-touch-callout: none;
  user-select: none;
  -webkit-user-select: none;
}
/* A bigger target than the circle: the smallest phones have no room for a bigger circle. */
.hold::after {
  content: "";
  position: absolute;
  inset: -0.75rem;
}
.countdown {
  position: fixed;
  top: 50%;
  left: 50%;
  z-index: 10;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  width: max-content;
  max-width: calc(100vw - 2rem);
  padding: 1.5rem;
  border-radius: 28px;
  background: var(--color-surface);
  color: var(--color-ink);
  text-align: center;
  transform: translate(-50%, -50%);
  pointer-events: none;
}
/* The ring is the timer itself, so it runs under reduced motion too. */
.ring {
  color: var(--color-primary);
  stroke-dasharray: 1;
  animation: fill var(--hold) linear !important;
}
@keyframes fill {
  from {
    stroke-dashoffset: 1;
  }
  to {
    stroke-dashoffset: 0;
  }
}
</style>
