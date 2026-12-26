<template>
  <!-- touch-none: a swipe steers instead of scrolling; stopping touchstart keeps it from pulling the phone menu open,
       and touchmove the sheet it may lie in from being pulled shut. -->
  <div
    ref="root"
    class="game-type stage game-stage relative mx-auto w-full touch-none select-none overflow-hidden rounded-2xl bg-scene-sky-low"
    role="group"
    :aria-label="t('web.run.title')"
    @pointerdown="onDown"
    @pointermove="onMove"
    @pointerup="onUp"
    @pointercancel="swipe = null"
    @contextmenu.prevent
    @touchstart.stop.passive
    @touchmove.stop.passive
  >
    <canvas ref="canvas" class="absolute inset-0 size-full font-display" aria-hidden="true" />

    <div v-if="hud" class="hud absolute inset-x-0 top-0 mx-auto flex max-w-2xl flex-col gap-2 p-2 sm:p-3" :inert="paused">
      <GameStatus class="status" :done="hud.done" :total="hud.total" :sound-on="run.soundOn()" :no-leave="!run.leave" @leave="run.leave" @sound="onSound" @pause="run.pause">
        <p v-if="hud.lives !== null" class="lives game-plate flex h-9 shrink-0 items-center gap-0.5 rounded-full px-2.5" role="img" :aria-label="t('web.feed.lives', { count: hud.lives })">
          <Heart v-for="n in LIVES" :key="n" :class="['size-5', n <= hud.lives ? 'fill-current text-hue-red' : 'text-control-line']" aria-hidden="true" />
        </p>
        <p class="coins game-plate flex h-9 shrink-0 items-center gap-1 rounded-full px-2.5 text-sm font-semibold tabular-nums" role="img" :aria-label="t('web.run.coins', { count: hud.coins })">
          <Coins class="size-4" aria-hidden="true" />{{ hud.coins }}
        </p>
      </GameStatus>
      <div ref="phrase" tabindex="-1" role="status" class="phrase game-plate rounded-2xl px-3 py-2 text-center outline-none">
        <p v-if="hint" class="hint text-sm text-ink-muted" :lang="run.hintLang()">{{ hint }}</p>
        <p lang="en" class="sentence break-words font-semibold"><span>
          <template v-for="(part, i) in hud.phrase.parts" :key="i">
            <template v-if="typeof part === 'string'">{{ part }}</template>
            <span v-else-if="gapAt(i) < hud.filled" :class="i === hud.missedPart ? 'text-danger underline underline-offset-4' : 'text-hue-green'">{{ part[0] }}</span>
            <span v-else class="gap" :class="{ current: gapAt(i) === hud.filled }"><span class="sr-only">…</span></span>
          </template>
        </span></p>
      </div>
      <div role="group" :aria-label="t('web.run.words')" :class="['lanes grid grid-cols-3 gap-2 transition-opacity', { 'opacity-0': !hud.words }]" lang="en" :inert="!hud.words">
        <button
          v-for="lane in [0, 1, 2]"
          :key="lane"
          type="button"
          :class="['lane game-plate min-h-12 rounded-xl px-1 text-base font-semibold leading-tight', { chosen: hud.lane === lane }]"
          :aria-pressed="hud.lane === lane"
          :disabled="hud.words?.[lane] === ''"
          @click="onLane(lane)"
        >
          {{ hud.words?.[lane] || "\u00a0" }}
        </button>
      </div>
    </div>

    <!-- Above the note, out of the way of the runner in the middle. -->
    <div v-if="hud" class="helpers pointer-events-none absolute inset-x-3 bottom-20 flex items-end justify-between" :inert="paused">
      <div class="flex flex-col items-start gap-2">
        <p v-if="hud.worth > 1" class="game-plate flex h-9 items-center gap-1 rounded-full px-2.5 text-sm font-semibold" role="img" :aria-label="t('web.run.worth', { count: hud.worth })"><Coins class="size-4" aria-hidden="true" />×{{ hud.worth }}</p>
        <p v-if="hud.spare" class="game-plate grid size-9 place-items-center rounded-full" role="img" :aria-label="t('web.run.shop.life')"><HeartPlus class="size-5 text-hue-red" aria-hidden="true" /></p>
        <p v-if="hud.shield" class="game-plate grid size-9 place-items-center rounded-full" role="img" :aria-label="t('web.run.shop.shield')"><Shield class="size-5 text-hue-blue" aria-hidden="true" /></p>
        <p v-if="hud.magnet" class="game-plate grid size-9 place-items-center rounded-full" role="img" :aria-label="t('web.run.magnet')"><Magnet class="size-5 text-hue-red" aria-hidden="true" /></p>
      </div>
      <button
        v-if="hints > 0"
        type="button"
        class="game-plate state-layer pointer-events-auto flex h-12 items-center gap-1.5 rounded-full px-4 text-base font-semibold disabled:opacity-60"
        :disabled="!hud.words || hud.hinted"
        :aria-label="t('web.run.hint', { count: hints })"
        :title="t('web.run.hint', { count: hints })"
        @click="onHint"
      >
        <Lightbulb class="size-5" aria-hidden="true" />{{ hints }}
      </button>
    </div>

    <p role="status" class="note absolute inset-x-3 bottom-4 mx-auto w-fit max-w-sm">
      <span v-if="hud?.note && !paused" class="game-plate block rounded-3xl px-5 py-2 text-center text-base font-semibold">
        <span v-if="hud.note === 'letter' && hud.hunt" lang="en" class="letters text-xl">{{ huntShown }}</span>
        <template v-else>{{ hud.note === "word" ? t("web.run.note.word", { word: hud.hunt?.word ?? "", count: HUNT_COINS }) : t(`web.run.note.${hud.note}`) }}</template>
      </span>
    </p>

    <div v-if="!hud" class="absolute inset-0 grid place-content-center bg-surface-muted p-4"><MonsterLoader :label="t('web.common.loading')" compact /></div>
    <GamePaused v-if="paused" :no-leave="!run.leave" @resume="resume" @leave="run.leave" />
  </div>
</template>

<script setup lang="ts">
import { Coins, Heart, HeartPlus, Lightbulb, Magnet, Shield } from "lucide-vue-next";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from "vue";
import type { StagedRun } from "../client/run-field";
import type { RunMove } from "../lib/phrase-run/hud";
import { HUNT_COINS, LIVES } from "../lib/phrase-run/run";
import { t } from "../vue/i18n";
import { useGamePause } from "../vue/use-game-pause";
import { fieldsOf } from "../vue/use-screen";
import GamePaused from "./GamePaused.vue";
import GameStatus from "./GameStatus.vue";
import MonsterLoader from "./MonsterLoader.vue";

const { run } = defineProps<{ run: StagedRun }>();

/** Shorter than this a finger's travel is a tap. */
const SWIPE = 16;
/** One long movement of the finger must not count as two swipes the same way. */
const SECOND_SWIPE = 90;

const root = ref<HTMLElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);
const phrase = ref<HTMLElement | null>(null);
const { hud, paused } = fieldsOf(run);
/** Hints left in the bag. */
const hints = computed(run.hints);

const hint = computed(() => hud.value?.phrase.hints[run.hintLang()]);
const huntShown = computed(() => {
  const { word = "", got = 0 } = hud.value?.hunt ?? {};
  return [...word].map((letter, i) => (i < got ? letter : "_")).join(" ");
});
const gapAt = (part: number): number =>
  (hud.value?.phrase.parts ?? []).slice(0, part).filter((other) => typeof other !== "string").length;

const focusPhrase = (): void => phrase.value?.focus({ preventScroll: true });
useGamePause(root, run);
// The pressed button is gone afterwards, so focus goes back to the phrase.
function resume(): void {
  run.resume();
  void nextTick(focusPhrase);
}

// By the key's place, not its character: WASD is written with other letters on a French or Cyrillic keyboard.
const KEYS: Readonly<Record<string, RunMove>> = {
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
  ArrowUp: "jump",
  KeyW: "jump",
  Space: "jump",
  ArrowDown: "duck",
  KeyS: "duck",
};
function onKey(event: KeyboardEvent): void {
  if (event.ctrlKey || event.metaKey || event.altKey || paused.value) return;
  if (event.code === "Escape" || event.code === "KeyP") {
    run.pause();
    return;
  }
  if (event.code === "KeyM") {
    if (!event.repeat) run.turnSound(!run.soundOn());
    return;
  }
  if (event.code === "KeyH") {
    if (!event.repeat && hints.value > 0) run.hint();
    return;
  }
  const move = KEYS[event.code];
  if (!move || (event.code === "Space" && event.target instanceof HTMLButtonElement)) return;
  event.preventDefault();
  if (!event.repeat) run.move(move);
}

const swipe = shallowRef<{ id: number; x: number; y: number; last: RunMove | null } | null>(null);
let swiped = false;
function onDown(event: PointerEvent): void {
  if (event.button !== 0 || paused.value) return;
  swipe.value = { id: event.pointerId, x: event.clientX, y: event.clientY, last: null };
  swiped = false;
}
function onMove(event: PointerEvent): void {
  const from = swipe.value;
  if (!from || from.id !== event.pointerId) return;
  const across = event.clientX - from.x;
  const down = event.clientY - from.y;
  const far = Math.max(Math.abs(across), Math.abs(down));
  if (far < SWIPE) return;
  const move: RunMove = Math.abs(across) > Math.abs(down) ? (across < 0 ? "left" : "right") : down < 0 ? "jump" : "duck";
  if (move === from.last && far < SECOND_SWIPE) return;
  // The finger may stay down: each new turn of it is a new swipe.
  swipe.value = { ...from, x: event.clientX, y: event.clientY, last: move };
  swiped = true;
  run.move(move);
}
/** A tap without movement jumps too. With words on the gate it points at one: a tap on the board itself must not dash past it. */
function onUp(event: PointerEvent): void {
  const from = swipe.value;
  swipe.value = null;
  if (!from || from.id !== event.pointerId || swiped) return;
  if (event.target instanceof Element && event.target.closest("button")) return;
  const box = root.value?.getBoundingClientRect();
  if (hud.value?.words && box) run.choose(Math.floor(((event.clientX - box.left) / box.width) * 3));
  else run.move("jump");
}
function onLane(lane: number): void {
  if (!swiped) run.choose(lane);
}
function onHint(event: MouseEvent): void {
  run.hint();
  // After a click with the mouse the space bar must jump again; the button itself is disabled now.
  if (event.detail > 0) focusPhrase();
}
function onSound(event: MouseEvent): void {
  run.turnSound(!run.soundOn());
  // After a click with the mouse the space bar must jump again, not press this button once more.
  if (event.detail > 0) focusPhrase();
}

onMounted(async () => {
  root.value?.scrollIntoView({ block: "start" });
  window.addEventListener("keydown", onKey);
  if (canvas.value) await run.draw(canvas.value);
  await nextTick();
  if (!paused.value) focusPhrase();
});
onBeforeUnmount(() => {
  run.putAway();
  window.removeEventListener("keydown", onKey);
});
</script>

<style scoped>
/* No room for everything on a small phone: the coins are counted at the end anyway. */
@media (max-width: 379px) {
  .coins {
    display: none;
  }
}
/* Two lines are held, so the words below never move while a phrase changes. */
.sentence {
  @apply text-xl;
  line-height: 1.3;
  min-height: 2.6em;
  display: grid;
  place-content: center;
}
.gap {
  display: inline-block;
  min-width: 2.2em;
  height: 1.05em;
  vertical-align: baseline;
  border-bottom: 4px solid var(--color-control-line);
}
.gap.current {
  border-color: var(--color-primary);
}
.letters {
  letter-spacing: 0.1em;
}
.lane.chosen {
  background: var(--color-primary);
  color: var(--color-primary-fg);
  outline: 3px solid var(--color-surface);
  outline-offset: -6px;
}
/* The smallest phones: three lines of a long language must leave half of the way in sight. */
@media (max-height: 600px) {
  .hud {
    gap: 0.25rem;
  }
  .phrase {
    padding-block: 0.25rem;
  }
}
/* On a low screen the way itself must stay in sight: the phrase shares a row with the hearts, and the bar gives way. */
@media (max-height: 480px) and (min-width: 560px) {
  .hud {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
  }
  .status {
    order: 1;
  }
  .lanes {
    order: 2;
    grid-column: 1 / -1;
  }
}
@media (max-height: 480px) {
  .hud {
    gap: 0.25rem;
    padding: 0.375rem;
  }
  .helpers {
    bottom: 0.75rem;
  }
  .phrase {
    padding-block: 0.25rem;
  }
  .sentence {
    @apply text-base;
    min-height: 0;
  }
  .lane {
    min-height: 2.75rem;
  }
}
</style>
