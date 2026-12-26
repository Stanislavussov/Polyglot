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
      <GameStatus class="status" :done="hud?.done ?? 0" :total="hud?.total ?? 1" :sound-on="saved.sound" @leave="ride.leave" @sound="onSound" @pause="ride.pause" />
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
      <button type="button" :class="['jump game-plate flex min-h-14 w-full items-center justify-center gap-2 rounded-xl px-3 text-xl font-semibold', { chosen: hud?.word?.wanted }]" @click="ride.jump">
        <component :is="hud?.word?.wanted ? Check : ArrowUp" class="size-5 shrink-0" aria-hidden="true" />{{ t("web.slope.jump") }}
      </button>
    </div>

    <div v-if="!hud" class="absolute inset-0 grid place-content-center bg-surface-muted p-4"><MonsterLoader :label="t('web.common.loading')" compact /></div>
    <GamePaused v-if="paused" @resume="resume" @leave="ride.leave" />
  </div>
</template>

<script setup lang="ts">
import { meaningOf } from "@polyglot/core/slope-pairs";
import { ArrowUp, Check, X } from "lucide-vue-next";
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import type { SlopeGame } from "../client/slope-game";
import { t } from "../vue/i18n";
import { useGamePause } from "../vue/use-game-pause";
import { fieldsOf } from "../vue/use-screen";
import GamePaused from "./GamePaused.vue";
import GameStatus from "./GameStatus.vue";
import MonsterLoader from "./MonsterLoader.vue";

const { ride } = defineProps<{ ride: SlopeGame }>();

const root = ref<HTMLElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);
const top = ref<HTMLElement | null>(null);
const bottom = ref<HTMLElement | null>(null);
const question = ref<HTMLElement | null>(null);
const { hud, paused, saved } = fieldsOf(ride);

const answer = computed(() => (hud.value?.word ? null : (hud.value?.answer ?? null)));
const good = computed(() => answer.value?.outcome === "caught" || answer.value?.outcome === "passed");
const pair = computed(() => (hud.value?.word ?? answer.value)?.pair ?? null);
const meaning = computed(() => pair.value && meaningOf(pair.value, ride.hintLang()));
const extra = computed(() => {
  if (!hud.value?.word) return pair.value?.example;
  return t(hud.value.word.kind === "meet" ? "web.slope.new" : "web.slope.hint");
});

const focusQuestion = (): void => question.value?.focus({ preventScroll: true });
useGamePause(root, ride);
// The pressed button is gone afterwards, so focus goes back to the question.
function resume(): void {
  ride.resume();
  void nextTick(focusQuestion);
}

const JUMPS: ReadonlySet<string> = new Set(["Space", "Enter", "ArrowUp", "KeyW"]);
function onKey(event: KeyboardEvent): void {
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || paused.value) return;
  const { code, target } = event;
  if (code === "Escape" || code === "KeyP") ride.pause();
  else if (code === "KeyM") ride.turnSound(!saved.value.sound);
  else if (JUMPS.has(code)) {
    // On a button these two keys press that button.
    if ((code === "Space" || code === "Enter") && target instanceof Element && target.closest("button")) return;
    event.preventDefault();
    ride.jump();
  }
}

function onPointer(event: PointerEvent): void {
  if (paused.value || !event.isPrimary || event.button !== 0) return;
  if (event.target instanceof Element && event.target.closest("button")) return;
  ride.jump();
}

function onSound(event: MouseEvent): void {
  ride.turnSound(!saved.value.sound);
  if (event.detail > 0) focusQuestion();
}

function makeRoom(): void {
  if (!bottom.value || !root.value) return;
  const { offsetTop, offsetHeight } = bottom.value;
  const below = offsetTop + offsetHeight >= root.value.clientHeight - 1;
  // On a low screen the button stands beside the texts and takes no height of its own.
  ride.makeRoom({ top: top.value?.offsetHeight ?? 0, bottom: below ? offsetHeight : 0 });
}
const sizes = new ResizeObserver(makeRoom);

onMounted(async () => {
  root.value?.scrollIntoView({ block: "start" });
  window.addEventListener("keydown", onKey);
  if (top.value) sizes.observe(top.value);
  if (bottom.value) sizes.observe(bottom.value);
  if (canvas.value) await ride.draw(canvas.value);
  makeRoom();
  await nextTick();
  if (!paused.value) focusQuestion();
});
onBeforeUnmount(() => {
  sizes.disconnect();
  ride.putAway();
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
