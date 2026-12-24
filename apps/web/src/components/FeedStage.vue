<template>
  <!-- touch-none: a drag carries a sweet instead of scrolling; stopping touchstart keeps it from pulling the phone menu open. -->
  <div
    ref="root"
    class="stage relative w-full touch-none select-none overflow-hidden rounded-2xl"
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
    <FeedScene />
    <div ref="monster" class="monster pointer-events-none absolute bottom-2 h-[34%] origin-bottom" :style="{ left: view.tone === 'missed' ? '18%' : '50%', transform: `translateX(-50%) scale(${size})` }">
      <FeedMonster :mood="mood" />
    </div>
    <button
      v-for="(option, i) in view.item.options"
      :key="`${view.index}-${i}`"
      :ref="(el) => setSweet(i, el)"
      type="button"
      :class="['sweet absolute left-0 top-0 touch-none font-bold', state(i), { held: held === i }]"
      :style="{ '--candy': candy(i) }"
      :lang="option.lang"
      :aria-disabled="view.tone !== 'play'"
      :aria-keyshortcuts="String(i + 1)"
      @click="onClick($event, i)"
    >
      <span class="body">
        <span class="pill"><span class="max-w-full break-words">{{ option.text }}</span></span>
        <component :is="i === view.item.right ? Check : X" v-if="view.tone === 'missed' && (i === view.item.right || i === view.choice)" :class="['absolute -right-1 -top-2 size-7 rounded-full p-1', i === view.item.right ? 'bg-hue-green text-hue-fg' : 'bg-danger text-surface']" aria-hidden="true" />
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
import FeedScene from "./FeedScene.vue";

const props = defineProps<{
  view: FeedView;
  label: string;
  seconds: number;
  /** From 0, hungry, to 1, full: the monster grows as it eats. */
  fullness: number;
  paused: boolean;
  /** The sweets stand still and wait: no race against time. */
  calm: boolean;
}>();
const emit = defineEmits<{ play: [choice: number | null] }>();

const CANDIES = ["yellow", "green", "violet", "red"];

const HEIGHT = 64;
const EDGE = 4;
/** Room above the highest sweet for its tick or cross. */
const TOP = 12;
const MIN_WIDTH = 84;
const MAX_WIDTH = 220;
const STEPPED_BELOW = 480;
const STEPPED_FROM_HEIGHT = 290;
/** How far beside a moving sweet a finger still counts as on it. */
const NEAR = 14;
/** A finger never lands perfectly still: less travel than this is a tap. */
const SLOP = 12;
/** A second tap meant for the last word must not answer the next one. */
const GUARD_MS = 180;
/** px per ms downwards: a flick towards the monster feeds it without carrying the sweet all the way. */
const FLICK = 0.28;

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
/** The lift of the lowest sweet: it is the one that must stop at the ground. */
let deepest = 0;
let sizes: ResizeObserver | undefined;

const size = computed(() => 0.85 + props.fullness * 0.4);
const mood = computed(() =>
  (props.view.tone === "missed" ? "yuck" : props.view.tone === "fed" || over.value ? "open" : "smile"));

const candy = (i: number) => `var(--color-candy-${CANDIES[(props.view.index + i) % CANDIES.length]})`;

function state(i: number): string {
  const { tone, item, choice } = props.view;
  if (tone === "play") return "";
  if (i === item.right) return tone === "fed" ? "eaten" : "right";
  return i === choice ? "wrong" : "dim";
}

function setSweet(i: number, el: unknown): void {
  const sweet = sweets[i];
  if (sweet) sweet.el = el instanceof HTMLElement ? el : null;
  else if (el instanceof HTMLElement) sweets[i] = { el, x: 0, width: 0, lift: 0, dx: 0, dy: 0 };
}

const ground = () => height * 0.72 - HEIGHT;
const top = (sweet: Sweet) => TOP + sweet.lift + progress * (ground() - TOP - deepest);
const liftStep = () => Math.min(26, height * 0.07);
const y = (sweet: Sweet) => top(sweet) + sweet.dy;

function place(sweet: Sweet): void {
  if (sweet.el) sweet.el.style.transform = `translate(${sweet.x + sweet.dx}px, ${y(sweet)}px)`;
}

/** The width a sweet needs so that its longest word stays whole. */
function neededWidth({ el }: Sweet): number {
  if (!el) return 0;
  el.style.width = "min-content";
  el.toggleAttribute("data-measuring", true);
  const width = el.offsetWidth;
  el.toggleAttribute("data-measuring", false);
  return Math.max(MIN_WIDTH, width);
}

/** Steps of the type scale, largest first: a word is as large as its sweet can hold. */
const SIZES = ["2xl", "xl", "base", "sm"];
function setSize({ el }: Sweet, step: number): void {
  // Not a class: Vue rewrites those with every answer.
  el?.setAttribute("data-size", SIZES[step] ?? "sm");
}
const spills = ({ el }: Sweet) => (el?.querySelector<HTMLElement>(".pill > span")?.offsetHeight ?? 0) > HEIGHT - 8;

const sum = (widths: readonly number[]) => widths.reduce((all, width) => all + width, 0);

/** Takes the missing room from the widest only: a long word can be hyphenated, a short one would be torn in half. */
function trim(widths: readonly number[], room: number): number[] {
  const narrowFirst = [...widths].sort((a, b) => a - b);
  let left = room;
  let cap = Number.POSITIVE_INFINITY;
  for (const [i, width] of narrowFirst.entries()) {
    cap = left / (narrowFirst.length - i);
    if (width > cap) break;
    left -= width;
    cap = Number.POSITIVE_INFINITY;
  }
  return widths.map((width) => Math.min(width, cap));
}

/** Places sweets side by side: each gets what its word needs and an equal share of what is left. */
function layRow(row: readonly Sweet[], widths: readonly number[], across: number): void {
  const room = across - EDGE * (row.length + 1);
  const given = trim(widths, room);
  const spare = Math.max(0, room - sum(given)) / row.length;
  let left = EDGE;
  row.forEach((sweet, i) => {
    const lane = (given[i] ?? 0) + spare;
    sweet.width = Math.min(lane, MAX_WIDTH);
    sweet.x = left + (lane - sweet.width) / 2;
    left += lane + EDGE;
  });
}

/**
 * The largest type all three words fit in, the same for all: a word larger than the others would look like the answer.
 * Says whether they fit at all.
 */
function fit(rows: readonly (readonly Sweet[])[], across: number): boolean {
  for (const [step] of SIZES.entries()) {
    for (const sweet of sweets) {
      setSize(sweet, step);
      sweet.el?.removeAttribute("data-hyphens");
    }
    const words = sweets.map(neededWidth);
    const widths = rows.map((row) => row.map((sweet) => words[sweets.indexOf(sweet)] ?? 0));
    rows.forEach((row, i) => layRow(row, widths[i] ?? [], across));
    sweets.forEach(({ el, width }, i) => {
      if (!el) return;
      el.style.width = `${width}px`;
      // Only a word wider than its sweet is hyphenated; a phrase breaks between its words.
      el.toggleAttribute("data-hyphens", width < (words[i] ?? 0));
    });
    const inRow = widths.every((row) => sum(row) + EDGE * (row.length + 1) <= across);
    if (inRow && !sweets.some(spills)) return true;
  }
  return false;
}

/**
 * A narrow stage hangs the middle sweet a row away from its neighbours, which gives each of them half the width.
 * A low one has little room left to fall then, so there it is done only for words that would be cut in one row.
 */
function measure(): void {
  const box = root.value;
  const [first, middle, last] = sweets;
  if (!box || !first || !middle || !last) return;
  height = box.clientHeight;
  const across = box.clientWidth;
  const tall = height >= STEPPED_FROM_HEIGHT;
  const stepped = across < STEPPED_BELOW && (tall || !fit([sweets], across));
  fit(stepped ? [[first, last], [middle]] : [sweets], across);
  // Which one hangs lowest follows the order number, never the answer.
  sweets.forEach((sweet, i) => {
    const low = (i === 1) === (props.view.index % 2 === 0);
    sweet.lift = stepped ? (low ? HEIGHT + 14 : 0) : ((i * 2 + props.view.index) % 3) * liftStep();
    place(sweet);
  });
  deepest = Math.max(...sweets.map((sweet) => sweet.lift));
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
  // Hidden for good at the end, not only see-through: nothing of it may stay on the monster.
  sweet.el.style.transition = "transform 0.28s ease-in, opacity 0.1s 0.24s, visibility 0s 0.34s";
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
/* A finger on the stage never scrolls the page, so the whole game has to fit the screen: 22rem is everything
   else around the stage. svh, not dvh: no resizing as Safari's bar folds. */
.stage {
  height: clamp(12rem, calc(100svh - 22rem), 32rem);
  -webkit-touch-callout: none;
}
/* On a phone the game covers the screen, and FeedView gives the stage the height that is left. */
@media (max-width: 767px), ((max-height: 480px) and (orientation: landscape)) {
  .stage {
    height: 100%;
  }
}
.sweet {
  height: 64px;
  padding: 0 11px;
  cursor: grab;
  hyphens: manual;
  line-height: 1.15;
  color: var(--color-candy-ink);
  will-change: transform;
}
.sweet[data-size="2xl"] {
  @apply text-2xl;
}
.sweet[data-size="xl"] {
  @apply text-xl;
}
.sweet[data-size="base"] {
  @apply text-base;
}
.sweet[data-size="sm"] {
  @apply text-sm;
}
.sweet[data-hyphens] {
  hyphens: auto;
}
.sweet[data-size] {
  @apply font-bold;
  line-height: 1.12;
}
/* The twisted ends of the wrapper: folds fanning out to a crimped edge. */
.sweet::before,
.sweet::after {
  content: "";
  position: absolute;
  top: 10px;
  width: 19px;
  height: 44px;
  background: repeating-linear-gradient(
    0deg,
    color-mix(in srgb, var(--candy) 72%, var(--color-scrim)) 0 4px,
    color-mix(in srgb, var(--candy) 75%, var(--color-monster-eye)) 6px 9px
  );
}
.sweet::before {
  left: 0;
  clip-path: polygon(0 4%, 22% 14%, 6% 26%, 24% 38%, 8% 50%, 24% 62%, 6% 74%, 22% 86%, 0 96%, 100% 66%, 100% 34%);
}
.sweet::after {
  right: 0;
  clip-path: polygon(100% 4%, 78% 14%, 94% 26%, 76% 38%, 92% 50%, 76% 62%, 94% 74%, 78% 86%, 100% 96%, 0 66%, 0 34%);
}
.body {
  position: relative;
  z-index: 1;
  display: block;
  height: 100%;
  animation: sway 2.6s ease-in-out infinite alternate;
}
.sweet:nth-of-type(2) .body {
  animation-delay: -1.3s;
}
/* A round sweet: light from above, shade below, a gloss on the shoulder. The middle, under the word, stays one colour. */
.pill {
  position: relative;
  display: grid;
  /* Not auto: a column as wide as the word would push it out under the edge instead of breaking it. */
  grid-template-columns: minmax(0, 1fr);
  height: 100%;
  place-items: center;
  overflow: hidden;
  border-radius: 26px;
  padding: 0 4px;
  text-align: center;
  background: linear-gradient(
    color-mix(in srgb, var(--candy) 62%, var(--color-monster-eye)),
    var(--candy) 34% 74%,
    color-mix(in srgb, var(--candy) 74%, var(--color-scrim))
  );
  /* Not a filter: a drop-shadow around a swaying sweet is painted anew every frame. */
  box-shadow: 0 5px 8px color-mix(in srgb, var(--color-scrim) 35%, transparent);
  outline: 3px solid transparent;
  transition: outline-color 0.15s;
}
.sweet[data-measuring] .pill {
  grid-template-columns: auto;
}
.pill::before {
  content: "";
  position: absolute;
  top: 4px;
  left: 14px;
  right: 14px;
  height: 7px;
  border-radius: 9px;
  background: color-mix(in srgb, var(--color-monster-eye) 70%, transparent);
}
.pill > span {
  position: relative;
}
/* After a miss it steps aside for the button that goes on, so its grimace stays in sight. */
.monster {
  transition:
    left 0.3s,
    transform 0.3s;
}
.held {
  z-index: 2;
  cursor: grabbing;
}
.held .pill {
  outline-color: var(--color-monster-eye);
}
.right .pill {
  outline-color: var(--color-monster-eye);
}
.wrong .pill {
  outline-color: var(--color-danger);
}
.right,
.wrong {
  z-index: 1;
}
.dim {
  opacity: 0.45;
}
.eaten {
  /* On its way to the mouth it passes over the other sweets, not under them. */
  z-index: 1;
  opacity: 0;
  visibility: hidden;
}
@keyframes sway {
  from {
    transform: rotate(-2deg);
  }
  to {
    transform: rotate(2deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .body {
    animation: none;
  }
}
@media (hover: hover) {
  .sweet[aria-disabled="false"]:hover .pill {
    outline-color: var(--color-monster-eye);
  }
}
</style>
