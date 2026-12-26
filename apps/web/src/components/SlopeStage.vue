<template>
  <!-- touch-none: a quick tap must jump, not scroll; stopping touchstart keeps it from pulling the phone menu open. -->
  <div
    ref="root"
    class="game-type stage game-stage relative mx-auto w-full touch-none select-none overflow-hidden rounded-2xl bg-surface-muted"
    role="group"
    :aria-label="t('web.slope.title')"
    @pointerdown="onPointer"
    @contextmenu.prevent
    @touchstart.stop.passive
  >
    <canvas ref="canvas" class="absolute inset-0 size-full font-display" aria-hidden="true" />

    <div ref="top" :class="['hud absolute inset-x-0 top-0 mx-auto flex max-w-2xl flex-col gap-2 p-2 sm:p-3', { invisible: !hud }]" :inert="paused">
      <GameStatus class="status" :done="hud?.done ?? 0" :total="hud?.total ?? 1" :sound-on="soundOn" @leave="emit('leave')" @sound="onSound" @pause="pause" />
      <div ref="question" tabindex="-1" role="status" class="question game-plate rounded-2xl px-3 py-2 text-center outline-none">
        <template v-if="pair && meaning">
          <p class="break-words text-base" :lang="meaning.lang">{{ meaning.text }}</p>
          <p lang="en" class="break-words text-xl font-semibold">
            <component :is="good ? Check : X" v-if="answer?.kind === 'ask'" :class="['mark size-5', good ? 'text-hue-green' : 'text-danger']" :aria-label="t(good ? 'web.run.note.right' : 'web.run.note.back')" />
            {{ pair.before }}
            <span v-if="hud?.word?.kind === 'ask'" class="try">{{ hud.head }}?</span>
            <span v-else :class="good || answer?.kind !== 'ask' ? 'text-hue-green' : 'text-danger underline underline-offset-4'">{{ pair.words[0] }}</span>
            {{ pair.after }}
          </p>
          <!-- Its line is always held, so the card never grows over the way. -->
          <p class="break-words text-sm text-ink-muted" :lang="hud?.word ? undefined : 'en'">{{ extra }}</p>
        </template>
        <template v-else-if="hud?.head">
          <p class="text-base">{{ t("web.slope.hold") }}</p>
          <p lang="en" class="text-2xl font-semibold text-primary">{{ hud.head }}</p>
          <p class="text-sm text-ink-muted">{{ t("web.slope.hint") }}</p>
        </template>
        <p v-else class="text-base">{{ t("web.slope.controls") }}</p>
      </div>
    </div>

    <div ref="bottom" class="bottom absolute inset-x-0 bottom-0 mx-auto max-w-sm p-2" :inert="paused || !hud">
      <button type="button" :class="['jump game-plate flex min-h-14 w-full items-center justify-center gap-2 rounded-xl px-3 text-xl font-semibold', { chosen: hud?.word?.wanted }]" @click="game?.jump()">
        <component :is="hud?.word?.wanted ? Check : ArrowUp" class="size-5 shrink-0" aria-hidden="true" />{{ t("web.slope.jump") }}
      </button>
    </div>

    <div v-if="!hud" class="absolute inset-0 grid place-content-center bg-surface-muted p-4"><MonsterLoader :label="t('web.common.loading')" compact /></div>
    <GamePaused v-if="paused" @resume="resume" @leave="emit('leave')" />
  </div>
</template>

<script setup lang="ts">
import { DEFAULT_MONSTER } from "@polyglot/core/learner-profile";
import { ArrowUp, Check, X } from "lucide-vue-next";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from "vue";
import { t } from "../lib/i18n";
import { ownMonster } from "../lib/own-monster";
import type { RunSound } from "../lib/phrase-run/sound";
import { type SlopeGame, type SlopeHud, type SlopeResult, startSlope } from "../lib/slope/game";
import { meaningOf } from "@polyglot/core/slope-pairs";
import type { Family } from "../lib/slope/ride";
import { useGamePause } from "../lib/use-game-pause";
import GamePaused from "./GamePaused.vue";
import GameStatus from "./GameStatus.vue";
import MonsterLoader from "./MonsterLoader.vue";

const props = defineProps<{
  families: readonly Family[];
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

const answer = computed(() => (hud.value?.word ? null : (hud.value?.answer ?? null)));
const good = computed(() => answer.value?.outcome === "caught" || answer.value?.outcome === "passed");
const pair = computed(() => (hud.value?.word ?? answer.value)?.pair ?? null);
const meaning = computed(() => pair.value && meaningOf(pair.value, props.hintLang));
const extra = computed(() => {
  if (!hud.value?.word) return pair.value?.example;
  return t(hud.value.word.kind === "meet" ? "web.slope.new" : "web.slope.hint");
});

const { paused, pause, resume: goOn } = useGamePause(root, () => game.value);
// The pressed button is gone afterwards, so focus goes back to the question.
function resume(): void {
  goOn();
  void nextTick(() => question.value?.focus({ preventScroll: true }));
}

const JUMPS: ReadonlySet<string> = new Set(["Space", "Enter", "ArrowUp", "KeyW"]);
function onKey(event: KeyboardEvent): void {
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || paused.value) return;
  const { code, target } = event;
  if (code === "Escape" || code === "KeyP") pause();
  else if (code === "KeyM") emit("sound", !props.soundOn);
  else if (JUMPS.has(code)) {
    // On a button these two keys press that button.
    if ((code === "Space" || code === "Enter") && target instanceof Element && target.closest("button")) return;
    event.preventDefault();
    game.value?.jump();
  }
}

function onPointer(event: PointerEvent): void {
  if (paused.value || !event.isPrimary || event.button !== 0) return;
  if (event.target instanceof Element && event.target.closest("button")) return;
  game.value?.jump();
}

function onSound(event: MouseEvent): void {
  emit("sound", !props.soundOn);
  if (event.detail > 0) question.value?.focus({ preventScroll: true });
}

function makeRoom(): void {
  if (!game.value || !bottom.value || !root.value) return;
  const { offsetTop, offsetHeight } = bottom.value;
  const below = offsetTop + offsetHeight >= root.value.clientHeight - 1;
  // On a low screen the button stands beside the texts and takes no height of its own.
  game.value.room = { top: top.value?.offsetHeight ?? 0, bottom: below ? offsetHeight : 0 };
}
const sizes = new ResizeObserver(makeRoom);

async function begin(): Promise<void> {
  if (!canvas.value) return;
  const started = await startSlope({
    canvas: canvas.value,
    monster: ownMonster.value ?? DEFAULT_MONSTER,
    families: props.families,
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
});
</script>

<style scoped>
.try {
  padding-inline: 0.35em;
  border: 2px dashed var(--color-primary);
  border-radius: 0.5rem;
}
.mark {
  display: inline-block;
  vertical-align: -0.15em;
}
.question {
  min-height: 6.5rem;
  display: grid;
  align-content: center;
}
.jump.chosen {
  background: var(--color-primary);
  color: var(--color-primary-fg);
}
/* The hint takes two lines here: held from the start, so the picture does not jump when it comes and goes. */
@media (max-width: 359px) {
  .question {
    min-height: 8rem;
  }
}
/* On a low screen the way itself must stay in sight: everything shares one row at the top. */
@media (max-height: 480px) and (min-width: 560px) {
  .hud {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 9.5rem;
    max-width: none;
    padding: 0.375rem;
  }
  .question {
    min-height: 5.5rem;
    padding-block: 0.25rem;
  }
  .status {
    order: 1;
    align-self: start;
  }
  .bottom {
    inset: 3.25rem 0.375rem auto auto;
    width: 9.5rem;
    padding: 0;
  }
  .jump {
    min-height: 2.75rem;
    font-size: 1rem;
  }
}
</style>
