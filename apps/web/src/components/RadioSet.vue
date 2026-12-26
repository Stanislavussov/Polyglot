<template>
  <!-- A steel receiver, the same in both themes. What it is worked with changes: the knob, then the buttons of a caught wave. -->
  <div ref="receiver" :class="['radio mx-auto grid w-full scroll-mb-[calc(var(--dock-h,0px)+var(--bar-room,0px)+1rem)] scroll-mt-20 gap-4 rounded-3xl p-4', { tuned: !tuning, silent: !$slots.default }]">
    <div class="glass rounded-2xl px-4 py-3">
      <svg class="block w-full" viewBox="0 0 200 54" aria-hidden="true">
        <g v-for="{ at: mark, x, named } in MARKS" :key="mark">
          <line :x1="x" :x2="x" :y1="named ? 24 : 32" y2="42" class="mark" />
          <text v-if="named" :x="x" y="13" class="number">{{ mark }}</text>
        </g>
        <!-- Voices met on the way, to come back to: a dot, and a cross for one that was not the wanted. -->
        <template v-for="{ at: spot, wrong } in spots" :key="spot">
          <path v-if="wrong" :d="`M${place(spot) - 3} 46l6 6m0-6l-6 6`" class="cross" />
          <circle v-else :cx="place(spot)" cy="49" r="3" class="dot" />
        </template>
        <line :x1="place(at)" :x2="place(at)" y1="2" y2="44" class="needle" />
      </svg>
      <div class="bar mt-3 h-2 overflow-hidden rounded-full" aria-hidden="true"><div class="level h-full rounded-full" :style="{ width: `${Math.max(3, near * 100)}%` }" /></div>
      <!-- Three lines are held: what is read here must not move the knob under the finger. -->
      <div role="status" class="readout mt-2 text-base">
        <p class="font-semibold">{{ status }}</p>
        <p v-if="readout" :lang="readout.lang" class="break-words">{{ readout.text }}</p>
      </div>
    </div>

    <div v-if="tuning" class="tuner flex items-center justify-center gap-4">
      <button type="button" class="key" :aria-label="t('web.radio.lower')" :title="t('web.radio.lower')" @click="press(-1)"><Minus class="size-5" aria-hidden="true" /></button>
      <div
        ref="knob"
        class="knob outline-none focus-visible:ring-4 focus-visible:ring-ring"
        role="slider"
        tabindex="0"
        :aria-label="t('web.radio.knob')"
        :aria-describedby="describedBy"
        :aria-valuemin="DIAL.low"
        :aria-valuemax="DIAL.high"
        :aria-valuenow="Math.round(at * 10) / 10"
        :aria-valuetext="status"
        @pointerdown="grab"
        @pointermove="drag"
        @pointerup="hand = null"
        @pointercancel="hand = null"
        @keydown="onKey"
      >
        <div class="face" :style="{ transform: `rotate(${((at - DIAL.middle) / MHZ_PER_TURN) * 360}deg)` }"><span class="notch" /></div>
      </div>
      <button type="button" class="key" :aria-label="t('web.radio.higher')" :title="t('web.radio.higher')" @click="press(1)"><Plus class="size-5" aria-hidden="true" /></button>
    </div>
    <slot v-else />
  </div>
</template>

<script setup lang="ts">
import { Minus, Plus } from "lucide-vue-next";
import { ref } from "vue";
import { t } from "../lib/i18n";
import { DIAL, onDial, stepAt } from "../lib/radio/radio";

const props = defineProps<{
  /** Where the needle stands, in megahertz. */
  at: number;
  /** From 0 to 1: how near the voice is. */
  near: number;
  status: string;
  /** What can be read of the voice, under the status. */
  readout?: { lang: string; text: string } | undefined;
  /** The voices already met. */
  spots: readonly { at: number; wrong: boolean }[];
  /** Id of the text that says whom to look for. */
  describedBy: string;
  tuning: boolean;
}>();
const emit = defineEmits<{ tune: [at: number] }>();

/** Slow enough to stop on a wave, quick enough to cross the dial in two and a half turns. */
const MHZ_PER_TURN = 8;
const place = (at: number): number => 8 + ((at - DIAL.low) / (DIAL.high - DIAL.low)) * 184;
const MARKS = Array.from({ length: DIAL.high - DIAL.low + 1 }, (_, i) => ({
  at: DIAL.low + i,
  x: place(DIAL.low + i),
  named: i % 5 === 0,
}));

const receiver = ref<HTMLElement | null>(null);
const knob = ref<HTMLElement | null>(null);
/** The angle of the finger on the knob; null while nobody holds it. */
const hand = ref<number | null>(null);

const tune = (at: number): void => emit("tune", onDial(at));
const press = (way: 1 | -1): void => tune(props.at + way * stepAt(props.near));

function angleOf(event: PointerEvent): number {
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
  return Math.atan2(event.clientY - box.top - box.height / 2, event.clientX - box.left - box.width / 2);
}

function grab(event: PointerEvent): void {
  if (event.button !== 0) return;
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  hand.value = angleOf(event);
}

function drag(event: PointerEvent): void {
  if (hand.value === null) return;
  const angle = angleOf(event);
  let turned = angle - hand.value;
  // Past nine o'clock the angle jumps from one end of the circle to the other.
  if (turned > Math.PI) turned -= 2 * Math.PI;
  if (turned < -Math.PI) turned += 2 * Math.PI;
  hand.value = angle;
  tune(props.at + (turned / (2 * Math.PI)) * MHZ_PER_TURN);
}

function onKey(event: KeyboardEvent): void {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const step = stepAt(props.near);
  const at = {
    ArrowUp: props.at + step,
    ArrowRight: props.at + step,
    ArrowDown: props.at - step,
    ArrowLeft: props.at - step,
    PageUp: props.at + 2,
    PageDown: props.at - 2,
    Home: DIAL.low,
    End: DIAL.high,
  }[event.key];
  if (at === undefined) return;
  event.preventDefault();
  tune(at);
}

/** All of it in sight: the knob is turned while the bar is watched. */
function takeUp(): void {
  receiver.value?.scrollIntoView({ block: "nearest" });
  knob.value?.focus({ preventScroll: true });
}
/** The caught wave at the top of the screen, and the words to put together under it. */
const settle = (): void => receiver.value?.scrollIntoView({ block: "start" });
defineExpose({ takeUp, settle });
</script>

<style scoped>
.radio {
  --steel: color-mix(in srgb, var(--color-monster-eye) 26%, var(--color-candy-ink));
  --steel-light: color-mix(in srgb, var(--color-monster-eye) 40%, var(--color-candy-ink));
  --amber: color-mix(in srgb, var(--color-monster-yellow) 70%, var(--color-monster-eye));
  max-width: 26rem;
  color: var(--color-monster-eye);
  background-color: var(--steel);
  background-image: linear-gradient(160deg, var(--steel-light), var(--steel) 45%);
}
.glass {
  background: var(--color-candy-ink);
}
.mark {
  stroke: color-mix(in srgb, var(--amber) 70%, var(--color-candy-ink));
  stroke-width: 1;
}
.number {
  fill: var(--amber);
  font: 600 10px var(--font-display);
  text-anchor: middle;
}
.needle {
  stroke: var(--color-monster-red);
  stroke-width: 2.5;
  stroke-linecap: round;
}
.dot {
  fill: var(--amber);
}
.cross {
  fill: none;
  stroke: var(--color-monster-eye);
  stroke-width: 2;
  stroke-linecap: round;
}
.readout {
  min-height: calc(3 * var(--leading-base));
}
.bar {
  background: color-mix(in srgb, var(--color-monster-eye) 18%, var(--color-candy-ink));
}
.level {
  background: var(--amber);
}
.knob {
  width: 9rem;
  height: 9rem;
  flex: none;
  border-radius: 9999px;
  cursor: grab;
  touch-action: none;
  user-select: none;
  background: var(--color-candy-ink);
  padding: 0.5rem;
}
.knob:active {
  cursor: grabbing;
}
.face {
  position: relative;
  height: 100%;
  border-radius: 9999px;
  background: conic-gradient(
    from 20deg,
    var(--steel-light),
    color-mix(in srgb, var(--color-monster-eye) 74%, var(--color-candy-ink)) 12%,
    var(--steel-light) 28%,
    color-mix(in srgb, var(--color-monster-eye) 64%, var(--color-candy-ink)) 46%,
    var(--steel-light) 62%,
    color-mix(in srgb, var(--color-monster-eye) 74%, var(--color-candy-ink)) 78%,
    var(--steel-light)
  );
}
.notch {
  position: absolute;
  top: 0.5rem;
  left: 50%;
  width: 0.375rem;
  height: 1.75rem;
  margin-left: -0.1875rem;
  border-radius: 9999px;
  background: var(--color-candy-ink);
}
.key {
  display: grid;
  width: 3rem;
  height: 3rem;
  flex: none;
  place-items: center;
  border-radius: 9999px;
  background: var(--color-candy-ink);
}
.key:hover {
  background: color-mix(in srgb, var(--color-monster-eye) 14%, var(--color-candy-ink));
}
/* In a phone's column the words come below the radio: a caught wave leaves the dial, with the needle on the voice, and the
   buttons; on a shorter phone only the buttons, or the words would not fit the screen. The container is the game's card. */
@container (max-width: 35.99rem) {
  .tuned .bar,
  .tuned .readout {
    display: none;
  }
  @media (max-height: 800px) {
    .tuned .glass,
    .tuned.silent {
      display: none;
    }
  }
}
/* The clue, the dial, the knob and the floating button are all in sight at once: a shorter phone gets a smaller knob. */
@media (max-height: 740px) {
  .radio:not(.tuned) {
    gap: 0.5rem;
    padding: 0.75rem;
  }
  .glass {
    padding-block: 0.5rem;
  }
  .knob {
    width: 7rem;
    height: 7rem;
  }
}
@media (max-height: 600px) {
  .radio {
    scroll-margin-bottom: calc(var(--dock-h, 0px) + var(--bar-room, 0px) + 0.25rem);
  }
  .bar {
    margin-top: 0.25rem;
  }
  .readout {
    min-height: calc(2 * var(--leading-base));
    margin-top: 0.25rem;
  }
  .knob {
    width: 5.5rem;
    height: 5.5rem;
  }
}
/* A phone on its side: the dial and the knob stand side by side, or one of them would be off the screen. */
@media (max-height: 480px) {
  .radio:not(.tuned) {
    max-width: none;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
  }
  .radio {
    scroll-margin-bottom: calc(var(--dock-h, 0px) + 0.5rem);
  }
  .glass {
    padding-block: 0.25rem;
  }
  .glass svg {
    height: 3.25rem;
  }
}
/* The smallest phones. */
@media (max-width: 359px) {
  .tuner {
    gap: 0.5rem;
  }
}
</style>
