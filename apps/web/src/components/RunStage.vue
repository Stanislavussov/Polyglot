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
      <GameStatus class="status" :done="hud.done" :total="hud.total" :sound-on="soundOn" :no-leave="noLeave" @leave="emit('leave')" @sound="onSound" @pause="pause">
        <p v-if="hud.lives !== null" class="lives game-plate flex h-9 shrink-0 items-center gap-0.5 rounded-full px-2.5" role="img" :aria-label="t('web.feed.lives', { count: hud.lives })">
          <Heart v-for="n in LIVES" :key="n" :class="['size-5', n <= hud.lives ? 'fill-current text-hue-red' : 'text-control-line']" aria-hidden="true" />
        </p>
        <p class="coins game-plate flex h-9 shrink-0 items-center gap-1 rounded-full px-2.5 text-sm font-semibold tabular-nums" role="img" :aria-label="t('web.run.coins', { count: hud.coins })">
          <Coins class="size-4" aria-hidden="true" />{{ hud.coins }}
        </p>
      </GameStatus>
      <div ref="phrase" tabindex="-1" role="status" class="phrase game-plate rounded-2xl px-3 py-2 text-center outline-none">
        <p v-if="hint" class="hint text-sm text-ink-muted" :lang="hintLang">{{ hint }}</p>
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
    <GamePaused v-if="paused" :no-leave="noLeave" @resume="resume" @leave="emit('leave')" />
  </div>
</template>

<script setup lang="ts">
import { DEFAULT_MONSTER } from "@polyglot/core/learner-profile";
import { Coins, Heart, HeartPlus, Lightbulb, Magnet, Shield } from "lucide-vue-next";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from "vue";
import { t } from "../lib/i18n";
import { loadPart } from "../lib/load-part";
import { ownMonster } from "../lib/own-monster";
import type { RunEngine, RunEngineOptions, RunHud, RunMove, RunResult } from "../lib/phrase-run/engine";
import type { RunPhrase } from "@polyglot/core/run-phrases";
import { HUNT_COINS, LIVES } from "../lib/phrase-run/run";
import type { BagItem } from "../lib/phrase-run/shop";
import type { RunSound } from "../lib/phrase-run/sound";
import { useGamePause } from "../lib/use-game-pause";
import GamePaused from "./GamePaused.vue";
import GameStatus from "./GameStatus.vue";
import MonsterLoader from "./MonsterLoader.vue";

const props = defineProps<{
  phrases: readonly RunPhrase[];
  languages: readonly string[];
  /** The language the meaning of a phrase is given in. */
  hintLang: string;
  sound: RunSound;
  soundOn: boolean;
  /** Hints left in the bag. */
  hints: number;
  pace: Pick<RunEngineOptions, "calm" | "teach" | "short" | "threeLives" | "stackTips" | "dashTips" | "start" | "met" | "missed" | "spare" | "shield" | "trail">;
  /** Around it stands a way out already: the steps of onboarding have their own "Skip". */
  noLeave?: boolean;
}>();
const emit = defineEmits<{ started: []; leave: []; end: [result: RunResult]; failed: []; tip: [name: "stackTips" | "dashTips"]; met: [phraseId: string, right: boolean]; coins: [count: number]; spend: [item: BagItem]; sound: [on: boolean] }>();

/** Shorter than this a finger's travel is a tap. */
const SWIPE = 16;
/** One long movement of the finger must not count as two swipes the same way. */
const SECOND_SWIPE = 90;

const root = ref<HTMLElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);
const phrase = ref<HTMLElement | null>(null);
const hud = shallowRef<RunHud | null>(null);
let engine: RunEngine | null = null;
let gone = false;

const hint = computed(() => hud.value?.phrase.hints[props.hintLang]);
const huntShown = computed(() => {
  const { word = "", got = 0 } = hud.value?.hunt ?? {};
  return [...word].map((letter, i) => (i < got ? letter : "_")).join(" ");
});
const gapAt = (part: number): number =>
  (hud.value?.phrase.parts ?? []).slice(0, part).filter((other) => typeof other !== "string").length;

const { paused, pause, resume: goOn } = useGamePause(root, () => engine);
// The pressed button is gone afterwards, so focus goes back to the phrase.
function resume(): void {
  goOn();
  void nextTick(() => phrase.value?.focus({ preventScroll: true }));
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
    pause();
    return;
  }
  if (event.code === "KeyM") {
    if (!event.repeat) emit("sound", !props.soundOn);
    return;
  }
  if (event.code === "KeyH") {
    if (!event.repeat && props.hints > 0) engine?.hint();
    return;
  }
  const move = KEYS[event.code];
  if (!move || (event.code === "Space" && event.target instanceof HTMLButtonElement)) return;
  event.preventDefault();
  if (!event.repeat) engine?.move(move);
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
  engine?.move(move);
}
/** A tap without movement jumps too. With words on the gate it points at one: a tap on the board itself must not dash past it. */
function onUp(event: PointerEvent): void {
  const from = swipe.value;
  swipe.value = null;
  if (!from || from.id !== event.pointerId || swiped) return;
  if (event.target instanceof Element && event.target.closest("button")) return;
  const box = root.value?.getBoundingClientRect();
  if (hud.value?.words && box) choose(Math.floor(((event.clientX - box.left) / box.width) * 3));
  else engine?.move("jump");
}
/** The second tap on a word says that the choice is made: no need to wait for the gate. */
function choose(lane: number): void {
  if (hud.value?.lane === lane) engine?.move("jump");
  else engine?.steer(lane);
}
function onLane(lane: number): void {
  if (!swiped) choose(lane);
}
function onHint(event: MouseEvent): void {
  engine?.hint();
  // After a click with the mouse the space bar must jump again; the button itself is disabled now.
  if (event.detail > 0) phrase.value?.focus({ preventScroll: true });
}

function onSound(event: MouseEvent): void {
  emit("sound", !props.soundOn);
  // After a click with the mouse the space bar must jump again, not press this button once more.
  if (event.detail > 0) phrase.value?.focus({ preventScroll: true });
}

async function begin(): Promise<void> {
  if (!canvas.value) return;
  const { startRunEngine } = await loadPart("run-engine", () => import("../lib/phrase-run/engine"));
  if (gone) return;
  const started = await startRunEngine({
    ...props.pace,
    canvas: canvas.value,
    monster: ownMonster.value ?? DEFAULT_MONSTER,
    languages: props.languages,
    phrases: props.phrases,
    still: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    sound: props.sound,
    onHud: (next) => {
      if (next.note !== hud.value?.note) {
        if (next.note === "stackAgain") emit("tip", "stackTips");
        if (next.note === "dash") emit("tip", "dashTips");
      }
      hud.value = next;
    },
    onMet: (phraseId, right) => emit("met", phraseId, right),
    onCoins: (count) => emit("coins", count),
    onSpend: (item) => emit("spend", item),
    onEnd: (result) => emit("end", result),
  });
  // Left while the game was loading.
  if (gone) {
    started.dispose();
    return;
  }
  engine = started;
  emit("started");
  await nextTick();
  phrase.value?.focus({ preventScroll: true });
  if (document.hidden) pause();
}

onMounted(() => {
  root.value?.scrollIntoView({ block: "start" });
  window.addEventListener("keydown", onKey);
  begin().catch(() => {
    if (!gone) emit("failed");
  });
});
onBeforeUnmount(() => {
  gone = true;
  engine?.dispose();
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
