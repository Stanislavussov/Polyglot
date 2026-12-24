<template>
  <!-- touch-none: a finger steers instead of scrolling; stopping touchstart keeps it from pulling the phone menu open. -->
  <div
    ref="root"
    class="stage game-stage relative mx-auto w-full touch-none select-none overflow-hidden rounded-2xl bg-surface-muted"
    role="group"
    :aria-label="t('web.slope.title')"
    @pointerdown="onPointer"
    @pointermove="onPointer"
    @contextmenu.prevent
    @touchstart.stop.passive
  >
    <canvas ref="canvas" class="absolute inset-0 size-full font-display" aria-hidden="true" />

    <div ref="top" :class="['hud absolute inset-x-0 top-0 mx-auto flex max-w-2xl flex-col gap-2 p-2 sm:p-3', { invisible: !hud }]" :inert="paused">
      <GameStatus class="status" :done="hud?.done ?? 0" :total="hud?.total ?? 1" :sound-on="soundOn" @leave="emit('leave')" @sound="onSound" @pause="pause" />
      <div ref="question" tabindex="-1" role="status" class="question game-plate rounded-2xl px-3 py-2 text-center outline-none">
        <template v-if="gate && meaning">
          <p class="break-words text-base" :lang="meaning.lang">{{ meaning.text }}</p>
          <p lang="en" class="break-words text-xl font-semibold">
            {{ gate.pair.before }}
            <span v-if="hud?.open && gate.kind === 'ask'" class="gap"><span class="sr-only">…</span></span>
            <span v-else :class="gate.good || gate.kind === 'meet' ? 'text-hue-green' : 'text-danger underline underline-offset-4'">{{ gate.pair.words[0] }}</span>
            {{ gate.pair.after }}
          </p>
          <!-- Its line is always held, so the card never grows over the slope. -->
          <p class="extra break-words text-sm text-ink-muted" :lang="hud?.open ? undefined : 'en'">{{ extra }}</p>
        </template>
        <p v-else class="text-base">{{ t("web.slope.controls") }}</p>
      </div>
    </div>

    <div ref="bottom" class="absolute inset-x-0 bottom-0 mx-auto max-w-2xl p-1.5" :inert="paused || !hud?.open">
      <div role="group" :aria-label="t('web.run.words')" :class="['grid grid-cols-3 gap-1.5 transition-opacity', { 'opacity-0': !hud?.open }]" lang="en">
        <button
          v-for="column in [0, 1, 2]"
          :key="column"
          type="button"
          :class="['word game-plate flex min-h-14 items-center justify-center gap-1 rounded-xl px-1 text-xl font-semibold leading-tight', { chosen: hud?.column === column }]"
          :aria-pressed="hud?.column === column"
          @click="game?.choose(column)"
        >
          <Check v-if="gate?.kind === 'meet' && gate.words[column] === gate.pair.words[0]" class="size-5 shrink-0" :aria-label="t('web.run.note.right')" />
          <span class="min-w-0 break-words">{{ gate?.words[column] ?? "\u00a0" }}</span>
        </button>
      </div>
    </div>

    <div v-if="!hud" class="absolute inset-0 grid place-content-center bg-surface-muted p-4"><MonsterLoader :label="t('web.common.loading')" compact /></div>
    <GamePaused v-if="paused" @resume="resume" @leave="emit('leave')" />
  </div>
</template>

<script setup lang="ts">
import { DEFAULT_MONSTER } from "@polyglot/core/learner-profile";
import { Check } from "lucide-vue-next";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from "vue";
import { t } from "../lib/i18n";
import { ownMonster } from "../lib/own-monster";
import type { RunSound } from "../lib/phrase-run/sound";
import { type SlopeGame, type SlopeHud, type SlopeResult, startSlope } from "../lib/slope/game";
import { meaningOf, type PairKind, type WordPair } from "../lib/slope/pairs";
import { useGamePause } from "../lib/use-game-pause";
import GamePaused from "./GamePaused.vue";
import GameStatus from "./GameStatus.vue";
import MonsterLoader from "./MonsterLoader.vue";

const props = defineProps<{
  kind: PairKind;
  pairs: readonly WordPair[];
  known: ReadonlySet<string>;
  calm: boolean;
  /** The language the meanings are given in. */
  hintLang: string;
  sound: RunSound;
  soundOn: boolean;
}>();
const emit = defineEmits<{ started: []; leave: []; end: [result: SlopeResult]; failed: []; sound: [on: boolean] }>();

const root = ref<HTMLElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);
const top = ref<HTMLElement | null>(null);
const bottom = ref<HTMLElement | null>(null);
const question = ref<HTMLElement | null>(null);
const hud = shallowRef<SlopeHud | null>(null);
const game = shallowRef<SlopeGame | null>(null);
let gone = false;

const gate = computed(() => hud.value?.gate ?? null);
const meaning = computed(() => gate.value && meaningOf(gate.value.pair, props.hintLang));
const extra = computed(() => {
  if (!hud.value?.open) return gate.value?.pair.example;
  return gate.value?.kind === "meet" ? t("web.slope.new") : "\u00a0";
});

const { paused, pause, resume: goOn } = useGamePause(root, () => game.value);
// The pressed button is gone afterwards, so focus goes back to the question.
function resume(): void {
  goOn();
  void nextTick(() => question.value?.focus({ preventScroll: true }));
}

// By the key's place, not its character: WASD is written with other letters on a French or Cyrillic keyboard.
const WAYS: Readonly<Record<string, -1 | 1>> = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
const COLUMNS: Readonly<Record<string, number>> = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 };
let held: string | null = null;
function onKey(event: KeyboardEvent): void {
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || paused.value) return;
  const { code } = event;
  if (code === "Escape" || code === "KeyP") pause();
  else if (code === "KeyM") emit("sound", !props.soundOn);
  else if (WAYS[code]) {
    event.preventDefault();
    held = code;
    game.value?.hold(WAYS[code]);
  } else if (COLUMNS[code] !== undefined && hud.value?.open) game.value?.choose(COLUMNS[code]);
}
function onKeyUp(event: KeyboardEvent): void {
  if (event.code !== held) return;
  held = null;
  game.value?.hold(0);
}
/** A key let go in another window is never heard of. */
function letGo(): void {
  if (held) game.value?.hold(0);
  held = null;
}

function onPointer(event: PointerEvent): void {
  if (event.buttons === 0 || paused.value || !canvas.value) return;
  if (event.target instanceof Element && event.target.closest("button")) return;
  game.value?.steer(event.clientX - canvas.value.getBoundingClientRect().left);
}

function onSound(event: MouseEvent): void {
  emit("sound", !props.soundOn);
  if (event.detail > 0) question.value?.focus({ preventScroll: true });
}

function makeRoom(): void {
  if (game.value) game.value.room = { top: top.value?.offsetHeight ?? 0, bottom: bottom.value?.offsetHeight ?? 0 };
}
const sizes = new ResizeObserver(makeRoom);

async function begin(): Promise<void> {
  if (!canvas.value) return;
  const started = await startSlope({
    canvas: canvas.value,
    monster: ownMonster.value ?? DEFAULT_MONSTER,
    kind: props.kind,
    pairs: props.pairs,
    known: props.known,
    calm: props.calm,
    still: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    sound: props.sound,
    onHud: (next) => {
      hud.value = next;
    },
    onEnd: (result) => emit("end", result),
  });
  // Left while the game was loading.
  if (gone) {
    started.dispose();
    return;
  }
  game.value = started;
  makeRoom();
  emit("started");
  await nextTick();
  question.value?.focus({ preventScroll: true });
  if (document.hidden) pause();
}

onMounted(() => {
  root.value?.scrollIntoView({ block: "start" });
  window.addEventListener("keydown", onKey);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", letGo);
  if (top.value) sizes.observe(top.value);
  if (bottom.value) sizes.observe(bottom.value);
  begin().catch(() => {
    if (!gone) emit("failed");
  });
});
onBeforeUnmount(() => {
  gone = true;
  sizes.disconnect();
  game.value?.dispose();
  window.removeEventListener("keydown", onKey);
  window.removeEventListener("keyup", onKeyUp);
  window.removeEventListener("blur", letGo);
});
</script>

<style scoped>
.gap {
  display: inline-block;
  min-width: 2.6em;
  height: 1.05em;
  vertical-align: baseline;
  border-bottom: 4px solid var(--color-primary);
}
.question {
  min-height: 6rem;
  display: grid;
  align-content: center;
}
.word.chosen {
  background: var(--color-primary);
  color: var(--color-primary-fg);
  outline: 3px solid var(--color-surface);
  outline-offset: -6px;
}
/* On a low screen the way itself must stay in sight: the question shares a row with the buttons. */
@media (max-height: 480px) {
  .hud {
    gap: 0.25rem;
    padding: 0.375rem;
  }
  .question {
    min-height: 4.75rem;
    padding-block: 0.25rem;
  }
  .word {
    min-height: 2.75rem;
  }
}
@media (max-height: 480px) and (min-width: 560px) {
  .hud {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
  }
  .status {
    order: 1;
  }
}
</style>
