<template>
  <!-- A steel padlock, the same in both themes. Each dial turns by its arrows, by a finger moved up or down it, by the
       arrow keys or by typing the digit. -->
  <div :class="['lock mx-auto w-full', { open, shut }]" role="group" :aria-label="label">
    <svg class="shackle mx-auto block" viewBox="0 0 120 84" aria-hidden="true"><path d="M22 84V50a38 38 0 0 1 76 0v34" /></svg>
    <div class="body flex justify-center gap-3 rounded-3xl px-4 py-1">
      <div v-for="(digit, i) in dials" :key="i" class="dial flex min-w-0 flex-1 flex-col items-center">
        <button type="button" class="arrow" tabindex="-1" :disabled="open" :aria-label="t('web.lock.up', { n: i + 1 })" @click="turn(i, digit + 1)"><ChevronUp class="size-6" aria-hidden="true" /></button>
        <div
          ref="drums"
          class="drum grid w-full place-items-center overflow-hidden rounded-2xl font-bold tabular-nums"
          role="spinbutton"
          :tabindex="open ? -1 : 0"
          aria-valuemin="0"
          aria-valuemax="9"
          :aria-valuenow="digit"
          :aria-disabled="open"
          :aria-label="t('web.lock.dial', { n: i + 1 })"
          @keydown="onKey($event, i)"
          @pointerdown="grab($event, i)"
          @pointermove="drag"
          @pointerup="held = null"
          @pointercancel="held = null"
        >
          <span class="near text-xl" aria-hidden="true">{{ (digit + 1) % 10 }}</span>
          <span class="text-3xl">{{ digit }}</span>
          <span class="near text-xl" aria-hidden="true">{{ (digit + 9) % 10 }}</span>
        </div>
        <button type="button" class="arrow" tabindex="-1" :disabled="open" :aria-label="t('web.lock.down', { n: i + 1 })" @click="turn(i, digit - 1)"><ChevronDown class="size-6" aria-hidden="true" /></button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ChevronDown, ChevronUp } from "lucide-vue-next";
import { shallowRef, useTemplateRef } from "vue";
import { haptic } from "../lib/haptics";
import { t } from "../lib/i18n";

const props = defineProps<{ dials: readonly number[]; open: boolean; /** The last code was wrong. */ shut: boolean; label: string }>();
const emit = defineEmits<{ turn: [dial: number, digit: number]; submit: [] }>();

/** A finger moves the drum one digit for about the distance to the next one. */
const DIGIT_PX = 28;
const drums = useTemplateRef<HTMLElement[]>("drums");
const held = shallowRef<{ dial: number; y: number; from: number; moved: number } | null>(null);

function turn(dial: number, digit: number): void {
  haptic("tick");
  emit("turn", dial, digit);
}

function grab(event: PointerEvent, dial: number): void {
  if (props.open || event.button !== 0) return;
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  held.value = { dial, y: event.clientY, from: props.dials[dial] ?? 0, moved: 0 };
}

function drag(event: PointerEvent): void {
  const drum = held.value;
  if (!drum) return;
  const moved = Math.round((event.clientY - drum.y) / DIGIT_PX);
  if (moved === drum.moved) return;
  held.value = { ...drum, moved };
  // The next digit stands above, so pulling the drum down brings it in.
  turn(drum.dial, drum.from + moved);
}

function onKey(event: KeyboardEvent, dial: number): void {
  if (props.open || event.ctrlKey || event.metaKey || event.altKey) return;
  const digit = props.dials[dial] ?? 0;
  const step = { ArrowUp: digit + 1, ArrowDown: digit - 1, Home: 0, End: 9 }[event.key];
  if (event.key === "Enter") emit("submit");
  else if (event.key === "ArrowLeft") drums.value?.[dial - 1]?.focus();
  else if (event.key === "ArrowRight") drums.value?.[dial + 1]?.focus();
  else if (step !== undefined) turn(dial, step);
  else if (/^\d$/.test(event.key)) {
    turn(dial, Number(event.key));
    drums.value?.[dial + 1]?.focus();
  } else return;
  event.preventDefault();
}
</script>

<style scoped>
.lock {
  --steel: color-mix(in srgb, var(--color-monster-eye) 26%, var(--color-candy-ink));
  --steel-light: color-mix(in srgb, var(--color-monster-eye) 40%, var(--color-candy-ink));
  max-width: 18rem;
  color: var(--color-monster-eye);
}
.shackle {
  width: 42%;
  margin-bottom: -1.25rem;
  fill: none;
  stroke: var(--steel-light);
  stroke-width: 20;
  transform: translateY(0.5rem);
  transform-origin: 82% 100%;
  transition: transform 0.45s cubic-bezier(0.3, 1.4, 0.5, 1);
}
.open .shackle {
  transform: translateY(-0.4rem) rotate(-14deg);
}
.body {
  position: relative;
  background-color: var(--steel);
  background-image: linear-gradient(160deg, var(--steel-light), var(--steel) 45%);
}
.shut .body {
  animation: shake 0.35s;
}
.drum {
  height: 7rem;
  grid-template-rows: 1fr auto 1fr;
  background-color: var(--color-candy-ink);
  background-image: linear-gradient(
    var(--color-candy-ink),
    color-mix(in srgb, var(--color-monster-eye) 14%, var(--color-candy-ink)) 50%,
    var(--color-candy-ink)
  );
  cursor: ns-resize;
  touch-action: none;
  user-select: none;
}
.open .drum {
  cursor: default;
}
.near {
  color: color-mix(in srgb, var(--color-monster-eye) 55%, var(--color-candy-ink));
}
.open .near {
  visibility: hidden;
}
.arrow {
  display: grid;
  width: 100%;
  height: 2.75rem;
  place-items: center;
  border-radius: 1rem;
}
.arrow:hover:not(:disabled) {
  background: color-mix(in srgb, var(--color-monster-eye) 14%, transparent);
}
.arrow:disabled {
  visibility: hidden;
}
/* A tablet is held further away, and a large screen has the room. */
@media (min-width: 700px) and (min-height: 700px) {
  .lock {
    max-width: 22rem;
  }
  .drum {
    height: 10rem;
  }
  .body {
    padding-block: 0.5rem;
  }
}
/* A phone on its side: the whole lock and its button fit under the header. */
@media (max-height: 480px) {
  .shackle {
    width: 28%;
  }
  .drum {
    height: 6.5rem;
  }
}
@keyframes shake {
  20%,
  60% {
    transform: translateX(-6px);
  }
  40%,
  80% {
    transform: translateX(6px);
  }
}
</style>
