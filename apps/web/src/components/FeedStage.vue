<template>
  <!-- touch-none: a drag carries a sweet instead of scrolling; stopping touchstart keeps it from pulling the phone menu open. -->
  <div
    ref="root"
    class="stage relative w-full touch-none select-none overflow-hidden rounded-2xl bg-primary-soft"
    role="group"
    :aria-label="label"
    @pointerdown="onDown"
    @pointermove="onMove"
    @pointerup="onUp"
    @pointercancel="letGo"
    @lostpointercapture="letGo"
    @contextmenu.prevent
    @touchstart.stop.passive
  >
    <div ref="monster" class="pointer-events-none absolute bottom-2 left-1/2 h-[34%] origin-bottom transition-transform duration-300" :style="{ transform: `translateX(-50%) scale(${size})` }">
      <FeedMonster :mood="mood" />
    </div>
    <button
      v-for="(option, i) in view.item.options"
      :key="`${view.index}-${i}`"
      :ref="(el) => setSweet(i, el)"
      type="button"
      :class="['sweet absolute left-0 top-0 touch-none rounded-3xl text-sm font-semibold leading-tight sm:text-base', state(i), hue(i).ends, { held: held === i }]"
      :lang="option.lang"
      :aria-disabled="view.tone !== 'play'"
      :aria-keyshortcuts="String(i + 1)"
      @click="onClick($event, i)"
    >
      <span :class="['pill relative grid h-full place-items-center rounded-3xl px-0.5 text-center', hue(i).pill]">
        <span class="max-w-full break-words">{{ option.text }}</span>
        <component :is="i === view.item.right ? Check : X" v-if="view.tone === 'missed' && (i === view.item.right || i === view.choice)" class="absolute -top-2 right-0 size-5 rounded-full bg-surface p-0.5" aria-hidden="true" />
      </span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { Check, X } from "lucide-vue-next";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { haptic } from "../lib/haptics";
import type { FeedView } from "../lib/use-feed-game";
import FeedMonster from "./FeedMonster.vue";

const props = defineProps<{
  view: FeedView;
  label: string;
  seconds: number;
  streak: number;
  paused: boolean;
  /** The sweets stand still and wait: no race against time. */
  calm: boolean;
}>();
const emit = defineEmits<{ play: [choice: number | null] }>();

// Whole class names, as in lib/hues.ts: Tailwind only ships classes it finds spelled out.
const HUES = [
  { pill: "bg-hue-yellow-soft text-hue-yellow", ends: "text-hue-yellow" },
  { pill: "bg-hue-green-soft text-hue-green", ends: "text-hue-green" },
  { pill: "bg-hue-violet-soft text-hue-violet", ends: "text-hue-violet" },
  { pill: "bg-hue-red-soft text-hue-red", ends: "text-hue-red" },
] as const;
const WRONG = { pill: "bg-danger-soft text-danger", ends: "text-danger" } as const;

const HEIGHT = 60;
const EDGE = 4;
const MIN_WIDTH = 76;
const MAX_WIDTH = 220;
/** How far beside a moving sweet a finger still counts as on it. */
const NEAR = 14;
/** A finger never lands perfectly still: less travel than this is a tap. */
const SLOP = 12;
/** A second tap meant for the last word must not answer the next one. */
const GUARD_MS = 180;
const MAX_GROWTH = 1.25;
/** px per ms downwards: a flick towards the monster feeds it without carrying the sweet all the way. */
const FLICK = 0.35;

interface Sweet {
  el: HTMLElement | null;
  x: number;
  width: number;
  /** Extra height above the others, so the three never fall as one line. */
  lift: number;
  /** Where the finger moved it from its place in the fall. */
  dx: number;
  dy: number;
}
interface Drag {
  id: number;
  i: number;
  startX: number;
  startY: number;
  grabX: number;
  grabY: number;
  x: number;
  y: number;
  moved: boolean;
  trail: { at: number; x: number; y: number }[];
}

const root = ref<HTMLElement | null>(null);
const monster = ref<HTMLElement | null>(null);
const held = ref<number | null>(null);
const over = ref(false);
let sweets: Sweet[] = [];
let drag: Drag | null = null;
/** 0 at the top, 1 when the right sweet lands: a share of the way, so a resized or turned screen keeps its place. */
let progress = 0;
let bornAt = 0;
let last = 0;
let frame = 0;
let height = 0;
let sizes: ResizeObserver | undefined;

const size = computed(() => Math.min(MAX_GROWTH, 0.9 + props.streak * 0.05));
const mood = computed(() =>
  (props.view.tone === "missed" ? "yuck" : props.view.tone === "fed" || over.value ? "open" : "smile"));

function hue(i: number): { pill: string; ends: string } {
  if (props.view.tone === "missed" && i === props.view.choice) return WRONG;
  return HUES[(props.view.index + i) % HUES.length] ?? HUES[0];
}

function state(i: number): string {
  const { tone, item, choice } = props.view;
  if (tone === "play") return "";
  if (i === item.right) return tone === "fed" ? "eaten" : "right";
  return i === choice ? "" : "dim";
}

function setSweet(i: number, el: unknown): void {
  const sweet = sweets[i];
  if (sweet) sweet.el = el instanceof HTMLElement ? el : null;
  else if (el instanceof HTMLElement) sweets[i] = { el, x: 0, width: 0, lift: 0, dx: 0, dy: 0 };
}

const ground = () => height * 0.72 - HEIGHT;
const top = (sweet: Sweet) => EDGE + sweet.lift + progress * (ground() - EDGE - 2 * liftStep());
const liftStep = () => Math.min(26, height * 0.07);
const y = (sweet: Sweet) => top(sweet) + sweet.dy;

function place(sweet: Sweet): void {
  if (sweet.el) sweet.el.style.transform = `translate(${sweet.x + sweet.dx}px, ${y(sweet)}px)`;
}

/** The width a sweet needs so that its longest word stays whole. */
function neededWidth({ el }: Sweet): number {
  if (!el) return 0;
  el.style.width = "min-content";
  // Automatic hyphens would count half a word as the longest one.
  el.style.hyphens = "manual";
  const width = el.offsetWidth;
  el.style.hyphens = "";
  return Math.max(MIN_WIDTH, width);
}

function measure(): void {
  const box = root.value;
  if (!box) return;
  height = box.clientHeight;
  const room = box.clientWidth - EDGE * (sweets.length + 1);
  // On a narrow phone three equal sweets break long words, so a long word borrows room from the short ones.
  const needed = sweets.map(neededWidth);
  const total = needed.reduce((sum, width) => sum + width, 0);
  const spare = Math.max(0, room - total) / Math.max(1, sweets.length);
  const squeeze = Math.min(1, room / total);
  let left = EDGE;
  sweets.forEach((sweet, i) => {
    const lane = (needed[i] ?? 0) * squeeze + spare;
    sweet.width = Math.min(lane, MAX_WIDTH);
    sweet.x = left + (lane - sweet.width) / 2;
    left += lane + EDGE;
    // Which one hangs lowest follows the order number, never the answer.
    sweet.lift = ((i * 2 + props.view.index) % 3) * liftStep();
    if (sweet.el) sweet.el.style.width = `${sweet.width}px`;
    place(sweet);
  });
}

function hang(): void {
  drop();
  progress = 0;
  bornAt = performance.now();
  sweets.length = props.view.item.options.length;
  for (const sweet of sweets) {
    Object.assign(sweet, { dx: 0, dy: 0 });
    if (sweet.el) sweet.el.style.transition = "";
  }
  measure();
}

const still = () => props.calm || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function tick(now: number): void {
  // A tab that slept hands over one huge step; the sweets must not land in it.
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  frame = requestAnimationFrame(tick);
  if (props.view.tone !== "play" || props.paused) return;
  if (!still()) progress += dt / props.seconds;
  if (progress >= 1) {
    drop();
    progress = 1;
    emit("play", null);
    return;
  }
  sweets.forEach((sweet, i) => {
    if (drag?.i === i) {
      sweet.dx = drag.x - drag.startX + drag.grabX;
      // The fall goes on under the finger, so the sweet's own place moves away from it; holding one stops no clock.
      sweet.dy = drag.y - drag.startY + drag.grabY - top(sweet);
    } else {
      const back = Math.exp(-14 * dt);
      sweet.dx *= back;
      sweet.dy *= back;
    }
    place(sweet);
  });
}

function sweetAt(clientX: number, clientY: number): number | null {
  const box = root.value?.getBoundingClientRect();
  if (!box) return null;
  const px = clientX - box.left;
  const py = clientY - box.top;
  let best: number | null = null;
  let nearest = NEAR;
  sweets.forEach((sweet, i) => {
    const left = sweet.x + sweet.dx;
    const above = y(sweet);
    const away = Math.hypot(Math.max(left - px, 0, px - left - sweet.width), Math.max(above - py, 0, py - above - HEIGHT));
    if (away <= nearest) {
      nearest = away;
      best = i;
    }
  });
  return best;
}

function overMonster(clientX: number, clientY: number): boolean {
  const box = monster.value?.getBoundingClientRect();
  return Boolean(box && clientX > box.left - 24 && clientX < box.right + 24 && clientY > box.top - 16);
}

function drop(): void {
  if (!drag) return;
  const { id } = drag;
  drag = null;
  held.value = null;
  over.value = false;
  if (root.value?.hasPointerCapture(id)) root.value.releasePointerCapture(id);
}

const playable = () => props.view.tone === "play" && !props.paused;

function onDown(event: PointerEvent): void {
  if (!playable() || drag || event.button !== 0 || performance.now() - bornAt < GUARD_MS) return;
  const i = sweetAt(event.clientX, event.clientY);
  const sweet = i === null ? undefined : sweets[i];
  if (i === null || !sweet) return;
  const { clientX: x, clientY: startY, pointerId: id, timeStamp: at } = event;
  drag = { id, i, startX: x, startY, grabX: sweet.dx, grabY: y(sweet), x, y: startY, moved: false, trail: [{ at, x, y: startY }] };
  held.value = i;
  haptic("tick");
  root.value?.setPointerCapture(id);
}

function onMove(event: PointerEvent): void {
  if (!drag || event.pointerId !== drag.id) return;
  drag.x = event.clientX;
  drag.y = event.clientY;
  drag.trail = [...drag.trail.filter((p) => event.timeStamp - p.at < 100), { at: event.timeStamp, x: drag.x, y: drag.y }];
  if (Math.hypot(drag.x - drag.startX, drag.y - drag.startY) > SLOP) drag.moved = true;
  over.value = drag.moved && overMonster(drag.x, drag.y);
}

/** A tap, a drop on the monster or a flick towards it feeds; let go anywhere else, the sweet floats back. */
function onUp(event: PointerEvent): void {
  if (!drag || event.pointerId !== drag.id) return;
  const { i, moved, trail, startY } = drag;
  const from = trail[0];
  const ms = Math.max(1, event.timeStamp - (from?.at ?? event.timeStamp));
  const down = (event.clientY - (from?.y ?? event.clientY)) / ms;
  const across = Math.abs(event.clientX - (from?.x ?? event.clientX)) / ms;
  const flicked = event.clientY - startY > 30 && down > FLICK && down > across;
  const fed = !moved || flicked || overMonster(event.clientX, event.clientY);
  drop();
  if (fed) emit("play", i);
}

function letGo(event: PointerEvent): void {
  if (drag && event.pointerId === drag.id) drop();
}

// Pointers are answered above; what is left is Enter, Space and a screen reader's press, which come without one.
function onClick(event: MouseEvent, i: number): void {
  if (event.detail === 0 && playable()) emit("play", i);
}

// By the key's place, not its character: a Czech or French keyboard types letters on the digit row.
function onKey(event: KeyboardEvent): void {
  const digit = /^(?:Digit|Numpad)([1-9])$/.exec(event.code)?.[1];
  if (!digit || event.repeat || event.ctrlKey || event.metaKey || event.altKey || !playable()) return;
  const i = Number(digit) - 1;
  if (i < sweets.length) emit("play", i);
}

function swallow(sweet: Sweet): void {
  const box = root.value;
  if (!sweet.el || !box) return;
  sweet.el.style.transition = "transform 0.28s ease-in, opacity 0.1s 0.24s";
  sweet.el.style.transform = `translate(${(box.clientWidth - sweet.width) / 2}px, ${height * 0.86 - HEIGHT / 2}px) scale(0.15)`;
}

// A held sweet is let go when the game stops under it, and a wrong answer shows every sweet back in its place.
watch(
  () => [props.view.tone, props.paused],
  () => {
    drop();
    const eaten = props.view.tone === "fed" ? sweets[props.view.item.right] : undefined;
    if (eaten) swallow(eaten);
    if (props.view.tone !== "missed") return;
    for (const sweet of sweets) {
      Object.assign(sweet, { dx: 0, dy: 0 });
      place(sweet);
    }
  },
);
watch(() => props.view.index, hang, { flush: "post" });

onMounted(() => {
  hang();
  sizes = new ResizeObserver(measure);
  if (root.value) sizes.observe(root.value);
  window.addEventListener("keydown", onKey);
  window.addEventListener("blur", drop);
  last = performance.now();
  frame = requestAnimationFrame(tick);
});
onBeforeUnmount(() => {
  cancelAnimationFrame(frame);
  sizes?.disconnect();
  window.removeEventListener("keydown", onKey);
  window.removeEventListener("blur", drop);
});
</script>

<style scoped>
/* A finger on the stage never scrolls the page, so the whole game has to fit between the header and the dock: 23rem is
   everything around the stage. svh, not dvh: it must not resize as Safari's bar folds. */
.stage {
  height: clamp(12rem, calc(100svh - 23rem), 32rem);
  -webkit-touch-callout: none;
}
/* A phone on its side: FeedView gives the stage the whole height. */
@media (max-height: 480px) and (orientation: landscape) {
  .stage {
    height: 100%;
  }
}
.sweet {
  height: 60px;
  padding: 0 7px;
  cursor: grab;
  hyphens: auto;
}
/* The twisted ends of the wrapper. */
.sweet::before,
.sweet::after {
  content: "";
  position: absolute;
  top: 14px;
  width: 12px;
  height: 32px;
  background: currentColor;
  opacity: 0.55;
}
.sweet::before {
  left: 0;
  clip-path: polygon(0 0, 100% 35%, 100% 65%, 0 100%, 35% 50%);
}
.sweet::after {
  right: 0;
  clip-path: polygon(100% 0, 0 35%, 0 65%, 100% 100%, 65% 50%);
}
.pill {
  transition: outline-color 0.15s;
  outline: 3px solid transparent;
}
.held {
  z-index: 2;
  cursor: grabbing;
}
.held .pill,
.right .pill {
  outline-color: currentColor;
}
.dim {
  opacity: 0.35;
}
.eaten {
  opacity: 0;
}
@media (hover: hover) {
  .sweet:hover .pill {
    outline-color: currentColor;
  }
}
</style>
