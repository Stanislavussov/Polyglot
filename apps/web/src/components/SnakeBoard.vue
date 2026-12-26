<template>
  <!-- touch-pan-y: a quick flick up or down scrolls the page, a held or sideways finger spells (board-gesture.ts);
       stopping touchstart keeps it from pulling the phone menu open. -->
  <div
    ref="root"
    class="board relative mx-auto w-full touch-pan-y select-none"
    role="group"
    :aria-label="t('web.snake.board')"
    @pointerdown="onDown"
    @pointermove="onMove"
    @pointerup="onUp"
    @pointercancel="onUp"
    @touchstart.stop.passive
    @touchmove="onTouchMove"
    @contextmenu.prevent
    @keydown="onKey"
  >
    <!-- The body lies under the tiles and shows only in the gaps, so it can never cover a letter. Stretched by half a gap
         on every side, one unit of the viewBox is exactly one cell. -->
    <svg class="pointer-events-none absolute -inset-[3px]" :viewBox="`0 0 ${board.size} ${board.size}`" aria-hidden="true">
      <polyline :points="body" fill="none" :stroke="BODY[tone]" stroke-width="0.46" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
    <div class="relative grid gap-1.5" :style="{ gridTemplateColumns: `repeat(${board.size}, minmax(0, 1fr))` }">
      <button
        v-for="(token, cell) in board.cells"
        :key="cell"
        type="button"
        :data-cell="cell"
        :tabindex="cell === focusCell ? 0 : -1"
        :aria-pressed="chain.includes(cell)"
        :lang="lang"
        :class="[
          'relative grid aspect-square place-items-center rounded-xl border font-display font-bold transition-colors duration-100',
          token.type === 'tile' ? 'text-sm' : 'text-2xl',
          chain.includes(cell) ? TILE[tone] : token.type === 'tile' ? 'border-control-line bg-primary-soft text-primary-soft-fg' : 'border-control-line bg-surface text-ink',
          cell === hint && 'ring-4 ring-ring',
          cell === held && !chain.includes(cell) && 'border-primary !bg-primary-soft',
        ]"
        @focus="focusCell = cell"
        @click="onClick($event, cell)"
      >
        {{ token.value }}
        <span v-if="cell === head" class="eyes" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { SnakeAction } from "@polyglot/core/word-snake";
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { boardGesture, HOLD_MS } from "../lib/board-gesture";
import { t } from "../lib/i18n";
import type { BoardTone, BoardView } from "../lib/use-snake-board";

const props = defineProps<{
  board: BoardView["board"];
  chain: number[];
  hint: number | null;
  tone: BoardTone;
  lang: string;
}>();
const emit = defineEmits<{ act: [action: SnakeAction] }>();

const TILE: Record<BoardTone, string> = {
  play: "border-primary bg-primary text-primary-fg",
  answer: "border-primary bg-primary text-primary-fg",
  solved: "border-hue-green bg-hue-green text-hue-fg",
  missed: "border-danger bg-danger-soft text-danger",
};
const BODY: Record<BoardTone, string> = {
  play: "var(--color-primary)",
  answer: "var(--color-primary)",
  solved: "var(--color-hue-green)",
  missed: "var(--color-danger)",
};

const root = ref<HTMLElement | null>(null);
const focusCell = ref(0);
const head = computed(() => (props.tone === "missed" ? undefined : props.chain[props.chain.length - 1]));
const body = computed(() =>
  props.chain.map((cell) => `${(cell % props.board.size) + 0.5},${Math.floor(cell / props.board.size) + 0.5}`).join(" "),
);

// While dragging, only a tile's inner circle counts, so a diagonal stroke does not catch the corners it passes.
const INNER_RADIUS = 0.42;

function cellAt(x: number, y: number, inner: boolean): number | null {
  const tile = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-cell]");
  if (!tile || !root.value?.contains(tile)) return null;
  const box = tile.getBoundingClientRect();
  if (inner && Math.hypot(x - box.left - box.width / 2, y - box.top - box.height / 2) > box.width * INNER_RADIUS) return null;
  return Number(tile.dataset.cell);
}

let pressed: number | null = null;
let last: number | null = null;
let dragging = false;
/** False while a finger may still turn out to be scrolling. */
let drawing = false;
let from = { x: 0, y: 0, at: 0 };
let holdTimer: ReturnType<typeof setTimeout> | undefined;
/** The letter a held finger has taken, lit so the learner sees they can go on. */
const held = ref<number | null>(null);

function draw(): void {
  drawing = true;
  held.value = pressed;
}

function letGo(): void {
  clearTimeout(holdTimer);
  pressed = null;
  drawing = false;
  held.value = null;
}

// The browser scrolls unless it is told otherwise on the very move that decides it.
function onTouchMove(event: TouchEvent): void {
  if (!drawing) return;
  // A sheet around the board is pulled shut by the same move.
  event.stopPropagation();
  if (event.cancelable) event.preventDefault();
}

onBeforeUnmount(() => clearTimeout(holdTimer));

// The next word can arrive under a finger that is still down; what it goes on to draw belongs to the old board.
watch(
  () => props.board,
  letGo,
);

function onDown(event: PointerEvent): void {
  if (!event.isPrimary || event.button !== 0) return;
  pressed = cellAt(event.clientX, event.clientY, false);
  last = pressed;
  dragging = false;
  if (pressed === null) return;
  root.value?.setPointerCapture(event.pointerId);
  from = { x: event.clientX, y: event.clientY, at: event.timeStamp };
  if (event.pointerType === "touch") holdTimer = setTimeout(draw, HOLD_MS);
  else drawing = true;
}

function onMove(event: PointerEvent): void {
  if (pressed === null || !event.isPrimary) return;
  if (!drawing) {
    const gesture = boardGesture(event.clientX - from.x, event.clientY - from.y, event.timeStamp - from.at);
    if (gesture === "scroll") letGo();
    if (gesture !== "draw") return;
    draw();
  }
  // A quick finger crosses a tile between two frames; the coalesced points still hold it.
  const points = event.getCoalescedEvents?.() ?? [];
  for (const { clientX, clientY } of points.length > 0 ? points : [event]) {
    const cell = cellAt(clientX, clientY, true);
    if (cell === null || cell === last) continue;
    if (!dragging) emit("act", { type: "start", cell: pressed });
    dragging = true;
    last = cell;
    emit("act", { type: "enter", cell });
  }
}

function onUp(event: PointerEvent): void {
  if (pressed === null || !event.isPrimary) return;
  const cell = pressed;
  letGo();
  if (dragging) emit("act", { type: "release" });
  else if (event.type === "pointerup") emit("act", { type: "tap", cell });
}

// The pointer handlers already played a tap; only a keyboard or a screen reader clicks with no pointer (detail 0).
function onClick(event: MouseEvent, cell: number): void {
  if (event.detail === 0) emit("act", { type: "tap", cell });
}

function onKey(event: KeyboardEvent): void {
  if (event.key === "Escape") {
    emit("act", { type: "clear" });
    return;
  }
  const { size } = props.board;
  const col = focusCell.value % size;
  const row = Math.floor(focusCell.value / size);
  const step = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[event.key];
  if (!step) return;
  event.preventDefault();
  const nextRow = row + (step[0] ?? 0);
  const nextCol = col + (step[1] ?? 0);
  if (nextRow < 0 || nextRow >= size || nextCol < 0 || nextCol >= size) return;
  root.value?.querySelector<HTMLElement>(`[data-cell="${nextRow * size + nextCol}"]`)?.focus();
}
</script>

<style scoped>
/* The whole game fits between the header and the dock, so nobody has to scroll in the middle of a word: 29.5rem is
   everything around the board, the list of played words under it included. Tiles stop shrinking at 44px. svh, not dvh: the board must not resize as Safari's bar folds. */
.board {
  max-width: clamp(15.25rem, calc(100svh - 29.5rem), 28rem);
}
/* The app's monster eyes, on the snake's last tile: along the top edge, clear of the letter under them. */
.eyes {
  position: absolute;
  top: 1px;
  left: 50%;
  width: 24px;
  height: 9px;
  transform: translateX(-50%);
  background:
    radial-gradient(circle at 4.5px 5px, var(--color-monster-pupil) 0 1.9px, var(--color-monster-eye) 2.4px 4.2px, transparent 4.6px),
    radial-gradient(circle at 19.5px 5px, var(--color-monster-pupil) 0 1.9px, var(--color-monster-eye) 2.4px 4.2px, transparent 4.6px);
}
</style>
