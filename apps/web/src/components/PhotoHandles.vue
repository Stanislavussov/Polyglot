<template>
  <!-- The two ends of a selection, as in any text on a phone. Smaller than a finger, so what is held reaches 44px outwards.
       Both stop at the edge of the photo: past it they would be cut off, or make the photo scroll. -->
  <template v-for="end in ends" :key="end.side">
    <span class="pointer-events-none absolute z-10 size-4 bg-primary shadow-card ring-2 ring-surface" :class="end.shape" :style="end.dot" />
    <span
      class="absolute z-10 size-11 cursor-ew-resize touch-none"
      :style="end.reach"
      data-handle
      @pointerdown.stop.prevent="(event) => onDown(event, end.side)"
      @pointermove="onMove"
      @pointerup="onUp"
      @pointercancel="onCancel"
      @touchstart.stop.passive
      @touchmove.stop.passive
      @click="onClick"
    />
  </template>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { Box } from "../lib/photo-match";

type Side = "start" | "end";

const props = defineProps<{ boxes: readonly Box[]; stage: HTMLElement | null }>();
/** `drag`: the point on the photo, in pixels, that the held end has been moved to. */
const emit = defineEmits<{ drag: [side: Side, point: { x: number; y: number }]; drop: []; cancel: [] }>();

/** Less than this is an unsteady tap. */
const MOVED = 6;

const percent = (part: number) => `${part * 100}%`;
const first = computed(() => props.boxes[0]!);
const last = computed(() => props.boxes.at(-1)!);

/** A square of `size` pixels outside this end of the selection, moved in where the photo ends. */
function outside(side: Side, size: number) {
  const box = side === "start" ? first.value : last.value;
  const x = percent(side === "start" ? box.x : box.x + box.width);
  return {
    left: side === "start" ? `max(0px, calc(${x} - ${size}px))` : `min(${x}, calc(100% - ${size}px))`,
    top: `min(${percent(box.y + box.height)}, calc(100% - ${size}px))`,
  };
}

const SHAPES = { start: "rounded-l-full rounded-br-full", end: "rounded-r-full rounded-bl-full" };
const ends = computed(() =>
  (["start", "end"] as const).map((side) => ({
    side,
    shape: SHAPES[side],
    dot: outside(side, 16),
    reach: outside(side, 44),
  })),
);

let held: { side: Side; pointer: number; x: number; y: number; from: { x: number; y: number }; moved: boolean } | null =
  null;

function onDown(event: PointerEvent, side: Side): void {
  if (!props.stage || held) return;
  const box = side === "start" ? first.value : last.value;
  const { width, height } = props.stage.getBoundingClientRect();
  // The end itself is followed, not the finger: the finger stands lower and would hide the word it picks.
  const from = { x: (side === "start" ? box.x : box.x + box.width) * width, y: (box.y + box.height / 2) * height };
  held = { side, pointer: event.pointerId, x: event.clientX, y: event.clientY, from, moved: false };
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
}

function onMove(event: PointerEvent): void {
  if (!held || event.pointerId !== held.pointer) return;
  const dx = event.clientX - held.x;
  const dy = event.clientY - held.y;
  if (!held.moved && Math.hypot(dx, dy) < MOVED) return;
  held.moved = true;
  emit("drag", held.side, { x: held.from.x + dx, y: held.from.y + dy });
}

let dragged = false;

function onUp(event: PointerEvent): void {
  if (!held || event.pointerId !== held.pointer) return;
  dragged = held.moved;
  held = null;
  if (dragged) emit("drop");
}

function onCancel(): void {
  held = null;
  emit("cancel");
}

/** The end of a drag is a click too; a plain tap goes on to the photo, for the word that lies under the handle. */
function onClick(event: MouseEvent): void {
  if (dragged) event.stopPropagation();
  dragged = false;
}
</script>
