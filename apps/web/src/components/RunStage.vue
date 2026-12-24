<template>
  <!-- touch-none: a swipe steers instead of scrolling; stopping touchstart keeps it from pulling the phone menu open. -->
  <div
    ref="root"
    class="stage relative mx-auto w-full touch-none select-none overflow-hidden rounded-2xl bg-scene-sky-low"
    role="group"
    :aria-label="t('web.run.title')"
    @pointerdown="onDown"
    @pointermove="onMove"
    @pointerup="onUp"
    @pointercancel="swipe = null"
    @contextmenu.prevent
    @touchstart.stop.passive
  >
    <canvas ref="canvas" class="absolute inset-0 size-full font-display" aria-hidden="true" />

    <div v-if="hud" class="hud absolute inset-x-0 top-0 mx-auto flex max-w-2xl flex-col gap-2 p-2 sm:p-3" :inert="paused">
      <div class="status flex items-center gap-2">
        <button type="button" class="plate btn-icon" :aria-label="t('web.feed.leave')" :title="t('web.feed.leave')" @click="emit('leave')"><X class="size-5" aria-hidden="true" /></button>
        <div class="h-3 min-w-0 flex-1 overflow-hidden rounded-full bg-surface" role="img" :aria-label="t('web.run.progress', { done: hud.done, total: hud.total })">
          <div class="h-full rounded-full bg-hue-green transition-[width]" :style="{ width: `${(hud.done / hud.total) * 100}%` }" />
        </div>
        <p class="plate flex h-9 shrink-0 items-center gap-0.5 rounded-full px-2.5" role="img" :aria-label="t('web.feed.lives', { count: hud.lives })">
          <Heart v-for="n in LIVES" :key="n" :class="['size-5', n <= hud.lives ? 'fill-current text-hue-red' : 'text-control-line']" aria-hidden="true" />
        </p>
        <p class="coins plate flex h-9 shrink-0 items-center gap-1 rounded-full px-2.5 text-sm font-semibold tabular-nums" role="img" :aria-label="t('web.run.coins', { count: hud.coins })">
          <Coins class="size-4" aria-hidden="true" />{{ hud.coins }}
        </p>
        <button type="button" role="switch" :aria-checked="soundOn" class="plate btn-icon" :aria-label="t('web.run.sound')" :title="t('web.run.sound')" @click="onSound"><component :is="soundOn ? Volume2 : VolumeX" :class="['size-5', { 'text-danger': !soundOn }]" aria-hidden="true" /></button>
        <button type="button" class="plate btn-icon" :aria-label="t('web.feed.pause')" :title="t('web.feed.pause')" @click="pause"><Pause class="size-4" aria-hidden="true" /></button>
      </div>
      <div ref="phrase" tabindex="-1" role="status" class="phrase plate rounded-2xl px-3 py-2 text-center outline-none">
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
          :class="['lane plate min-h-12 rounded-xl px-1 text-base font-semibold leading-tight', { chosen: hud.lane === lane }]"
          :aria-pressed="hud.lane === lane"
          @click="onLane(lane)"
        >
          {{ hud.words?.[lane] ?? "\u00a0" }}
        </button>
      </div>
    </div>

    <p role="status" class="note absolute inset-x-3 bottom-4 mx-auto w-fit max-w-sm">
      <span v-if="hud?.note && !paused" class="plate block rounded-3xl px-5 py-2 text-center text-base font-semibold">{{ t(`web.run.note.${hud.note}`) }}</span>
    </p>

    <div v-if="!hud" class="absolute inset-0 grid place-content-center bg-surface-muted p-4"><MonsterLoader :label="t('web.common.loading')" compact /></div>
    <div v-if="paused" class="absolute inset-0 grid place-content-center gap-4 rounded-2xl bg-surface-muted p-4 text-center">
      <p class="text-2xl font-semibold">{{ t("web.feed.paused") }}</p>
      <button ref="resumeButton" type="button" class="btn-primary" @click="resume">{{ t("web.feed.resume") }}</button>
      <button type="button" class="btn-secondary" @click="emit('leave')">{{ t("web.feed.leave") }}</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { DEFAULT_MONSTER } from "@polyglot/core/learner-profile";
import { Coins, Heart, Pause, Volume2, VolumeX, X } from "lucide-vue-next";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from "vue";
import { t } from "../lib/i18n";
import { loadPart } from "../lib/load-part";
import { ownMonster } from "../lib/own-monster";
import type { RunEngine, RunEngineOptions, RunHud, RunMove, RunResult } from "../lib/phrase-run/engine";
import type { RunPhrase } from "../lib/phrase-run/phrases";
import { LIVES } from "../lib/phrase-run/run";
import type { RunSound } from "../lib/phrase-run/sound";
import MonsterLoader from "./MonsterLoader.vue";

const props = defineProps<{
  phrases: readonly RunPhrase[];
  languages: readonly string[];
  /** The language the meaning of a phrase is given in. */
  hintLang: string;
  sound: RunSound;
  soundOn: boolean;
  pace: Pick<RunEngineOptions, "calm" | "teach" | "trainTips" | "start" | "met">;
}>();
const emit = defineEmits<{ started: []; leave: []; end: [result: RunResult]; failed: []; trainTip: []; met: [phraseId: string]; sound: [on: boolean] }>();

/** Shorter than this a finger's travel is a tap. */
const SWIPE = 16;
/** One long movement of the finger must not count as two swipes the same way. */
const SECOND_SWIPE = 90;

const root = ref<HTMLElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);
const phrase = ref<HTMLElement | null>(null);
const resumeButton = ref<HTMLElement | null>(null);
const hud = shallowRef<RunHud | null>(null);
const paused = ref(false);
let engine: RunEngine | null = null;
let gone = false;

const hint = computed(() => hud.value?.phrase.hints[props.hintLang]);
const gapAt = (part: number): number =>
  (hud.value?.phrase.parts ?? []).slice(0, part).filter((other) => typeof other !== "string").length;

function pause(): void {
  if (!engine?.pause()) return;
  paused.value = true;
  void nextTick(() => {
    if (!isOutside(document.activeElement)) resumeButton.value?.focus({ preventScroll: true });
  });
}

// The pressed button is gone afterwards, so focus goes back to the phrase.
function resume(): void {
  paused.value = false;
  engine?.resume();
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
/** A tap without movement jumps too. */
function onUp(event: PointerEvent): void {
  const from = swipe.value;
  swipe.value = null;
  if (!from || from.id !== event.pointerId || swiped) return;
  if (event.target instanceof Element && event.target.closest("button")) return;
  engine?.move("jump");
}
function onLane(lane: number): void {
  if (!swiped) engine?.steer(lane);
}

function onSound(event: MouseEvent): void {
  emit("sound", !props.soundOn);
  // After a click with the mouse the space bar must jump again, not press this button once more.
  if (event.detail > 0) phrase.value?.focus({ preventScroll: true });
}

const isOutside = (target: EventTarget | null): boolean =>
  target instanceof Element && target !== document.body && !root.value?.contains(target);
// Nobody watches a run in a hidden tab, or behind the menu that stays in reach while playing.
const onHidden = (): void => {
  if (document.hidden) pause();
};
const onFocus = (event: FocusEvent): void => {
  if (isOutside(event.target)) pause();
};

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
      if (next.note === "trainAgain" && hud.value?.note !== "trainAgain") emit("trainTip");
      hud.value = next;
    },
    onMet: (phraseId) => emit("met", phraseId),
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
  document.addEventListener("visibilitychange", onHidden);
  document.addEventListener("focusin", onFocus);
  begin().catch(() => {
    if (!gone) emit("failed");
  });
});
onBeforeUnmount(() => {
  gone = true;
  engine?.dispose();
  window.removeEventListener("keydown", onKey);
  document.removeEventListener("visibilitychange", onHidden);
  document.removeEventListener("focusin", onFocus);
});
</script>

<style scoped>
/* A finger on the stage never scrolls the page, so the whole game fits what the header and the dock leave. svh, not dvh:
   no resizing as Safari's bar folds. */
.stage {
  --room: calc(100svh - 2rem);
  height: min(var(--room), 52rem);
  scroll-margin-top: 1rem;
  -webkit-touch-callout: none;
}
@media (max-width: 767px) {
  .stage {
    --room: calc(100svh - 3.5rem - var(--dock-h, 0px) - 1rem);
    scroll-margin-top: 4rem;
  }
}
.plate {
  background: var(--color-surface);
  color: var(--color-ink);
}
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
.lane.chosen {
  background: var(--color-primary);
  color: var(--color-primary-fg);
  outline: 3px solid var(--color-surface);
  outline-offset: -6px;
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
  .status [role="img"].flex-1 {
    display: none;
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
