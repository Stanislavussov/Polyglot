<template>
  <!-- A modal dialog, so the menu behind cannot be reached by a finger, a key or a screen reader. The app opens its
       drawer on a swipe, so touches end here. Focus starts on the dialog itself: Safari would ring the way out. -->
  <dialog ref="dialog" autofocus tabindex="-1" class="stage" :data-theme="sleepy ? 'dark' : client.appearance.get().scene" :aria-label="t('web.kids.title')" @cancel.prevent="hinted = true" @close="emit('leave')" @touchstart.stop.passive @touchend.stop.passive @contextmenu.prevent>
    <FeedScene />
    <div class="relative flex h-full flex-col">
      <div class="flex items-center gap-4">
        <p v-if="hinted" role="status" class="ml-auto rounded-2xl bg-surface px-4 py-2 text-sm">{{ t("web.kids.hold") }}</p>
        <div v-else class="flex min-w-0 flex-1 items-center gap-2" aria-hidden="true">
          <div class="h-4 min-w-0 flex-1 overflow-hidden rounded-full bg-surface">
            <div class="h-full rounded-full bg-hue-green transition-[width]" :style="{ width: `${progress * 100}%` }" />
          </div>
          <!-- The surprise the way leads to: only its outline, so the child wants to see the rest. -->
          <span v-if="phase !== 'won'" class="prize"><span class="block size-full" :style="{ '--picture': `url(/kids/pictures/${prize}.svg)` }" /></span>
        </div>
        <!-- Here too, not only on the page before: it is in the middle of a lesson that a grown-up has had enough of it. -->
        <button type="button" class="music" :aria-pressed="musicOn" :aria-label="t('web.kids.music')" :title="t('web.kids.music')" @click="setMusic(!musicOn)">
          <Music class="size-5" aria-hidden="true" />
        </button>
        <!-- On the right: in full screen an iPad puts its own cross over the left corner. -->
        <HoldButton :label="t('web.kids.hold')" @held="emit('leave')" @short="hinted = true" />
      </div>

      <div v-if="phase === 'won'" class="scene-body">
        <div class="sticker"><img :src="`/kids/pictures/${sticker}.svg`" alt="" draggable="false" class="size-full" /></div>
        <p role="status" :class="sleepy ? 'goodnight' : 'sr-only'">{{ t(sleepy ? "web.kids.goodnight" : "web.kids.won") }}</p>
        <div class="flex items-end gap-6">
          <div :class="['h-28', { 'hop endless': !sleepy }]"><FeedMonster :mood="sleepy ? 'sleep' : 'smile'" /></div>
          <!-- Asleep, the monster still wakes for one more: a way on, but small and still, so the evening can end here. -->
          <button ref="go" type="button" :class="['go', { small: sleepy }]" :aria-label="t(sleepy ? 'web.kids.more' : 'web.kids.next')" :title="t(sleepy ? 'web.kids.more' : 'web.kids.next')" @click="emit('start')"><Play :class="['fill-current', sleepy ? 'size-6' : 'size-12']" aria-hidden="true" /></button>
        </div>
      </div>

      <div v-else class="scene-body">
        <button type="button" class="monster" :aria-label="t('web.kids.repeat')" :title="t('web.kids.repeat')" @click="emit('repeat')">
          <span :key="cheers" :class="['block h-full', cheers > 0 && MOVES[cheers % MOVES.length]]"><FeedMonster :mood="mood" /></span>
          <span :class="['speaker', { asking }]"><Volume2 class="size-6" aria-hidden="true" /></span>
        </button>

        <template v-if="step?.type === 'meet'">
          <button :key="step.item" type="button" class="tile meet" lang="en" @click="emit('repeat')">
            <span class="flex items-center justify-center gap-2">
              <span class="meet-picture"><KidsPicture :id="step.item" /></span>
              <span v-if="met?.example" class="meet-picture"><KidsPicture :id="met.example" /></span>
            </span>
            <span class="stage-text block">{{ met?.example ? kidsItem(met.example).text : met?.text }}</span>
          </button>
          <!-- A picture says its word, the arrow goes on: a child taps a picture to hear it, and must not lose it by that. -->
          <button type="button" :class="['go', { invisible: busy }]" :aria-label="t('web.kids.next')" @click="emit('next')"><Play class="size-12 fill-current" aria-hidden="true" /></button>
        </template>

        <ul v-else-if="step?.type === 'pairs'" :key="`pairs-${index}`" :class="['tiles cards', { written: step.words }]" lang="en">
          <li v-for="(id, at) in step.cards" :key="at">
            <button
              type="button"
              :class="['tile choice-tile', { back: !faceUp(at), right: matched.includes(at), hint: at === cardHint }]"
              :aria-label="faceUp(at) ? kidsItem(id).text : t('web.kids.card', { number: at + 1 })"
              @click="answerAt($event, () => emit('turn', at))"
            ><span v-if="faceUp(at) && step.words?.includes(at)" class="card-word" :style="{ '--letters': kidsItem(id).text.length }">{{ kidsItem(id).text }}</span><KidsPicture v-else-if="faceUp(at)" :id="id" /><PawPrint v-else class="size-full fill-current" aria-hidden="true" /></button>
          </li>
        </ul>

        <template v-else-if="step?.type === 'arrange'">
          <div class="arranged">
            <p class="flex justify-center gap-3" aria-hidden="true"><span v-for="id in step.pictures" :key="id" class="cue-picture"><KidsPicture :id="id" :color="arrangedColor" /></span></p>
            <p :key="`put-${index}`" :class="['pieces', { spelled: step.pictures.length === 1 }]" lang="en">
              <span v-for="(piece, at) in step.pieces" :key="at" :class="['gap', { current: at === placed.length }]">
                <template v-if="at < placed.length">{{ piece }}</template><span v-else class="invisible" aria-hidden="true">{{ piece }}</span>
              </span>
            </p>
          </div>
          <ul :key="`tiles-${index}`" class="pieces" lang="en">
            <li v-for="(tile, at) in step.tiles" :key="at">
              <button
                type="button"
                :class="['piece', { used: placed.includes(at), wrong: at === misfit, hint: at === tileHint && at !== misfit }]"
                :aria-disabled="placed.includes(at)"
                @click="answerAt($event, () => emit('put', at))"
              >{{ tile }}</button>
            </li>
          </ul>
        </template>

        <template v-else-if="step">
          <p v-if="step.type === 'find' && step.cue === 'word'" class="sentence stage-text" lang="en">{{ kidsItem(step.item).text }}</p>
          <div v-else-if="step.type === 'find' && step.cue === 'picture'" class="cue-picture"><KidsPicture :id="step.item" /></div>
          <p v-if="step.type === 'build'" class="sentence stage-text" lang="en">
            <template v-for="(id, at) in step.sentence.slots" :key="at">
              <span v-if="step.sentence.parts[at]">{{ step.sentence.parts[at] }}</span>
              <span :class="['slot', { current: at === slot }]"><KidsPicture v-if="at < slot" :id="id" :color="at === 1 ? sentenceColor : null" /></span>
            </template>
          </p>
          <ul :key="`${index}-${slot}`" :class="['tiles', { three: options.length > 2 }]" lang="en">
            <li v-for="id in options" :key="id">
              <button
                type="button"
                :class="['tile choice-tile', { 'word-tile': inWords, wrong: id === wrong, tried: tried.includes(id), right: busy && id === fed, other: busy && fed !== null && id !== fed, hint: !busy && id === hint && id !== wrong }]"
                :aria-label="kidsItem(id).text"
                :aria-disabled="tried.includes(id)"
                @click="answerAt($event, () => choose(id))"
              ><template v-if="inWords">{{ kidsItem(id).text }}</template><KidsPicture v-else :id="id" :color="step.type === 'build' ? sentenceColor : null" /></button>
            </li>
          </ul>
        </template>
      </div>
    </div>
    <KidsBurst v-if="phase === 'won'" key="won" big :from="from" :turn="0" />
    <KidsBurst v-else-if="cheers > 0" :key="cheers" :from="from" :turn="cheers" />
  </dialog>
</template>

<script setup lang="ts">
import { Music, PawPrint, Play, Volume2 } from "lucide-vue-next";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { openAddress } from "../lib/came-from";
import { t } from "../vue/i18n";
import { KIDS_COLORS, KIDS_TREATS, type KidsColor, kidsItem } from "../lib/kids-content";
import type { KidsStep } from "../lib/kids-lesson";
import { musicOn, setMusic } from "../lib/kids-music";
import { client } from "../vue/client";
import FeedMonster from "./FeedMonster.vue";
import FeedScene from "./FeedScene.vue";
import HoldButton from "./HoldButton.vue";
import KidsBurst from "./KidsBurst.vue";
import KidsPicture from "./KidsPicture.vue";

const props = defineProps<{
  phase: string;
  step: KidsStep | null;
  index: number;
  count: number;
  slot: number;
  options: string[];
  mood: "open" | "smile" | "yuck";
  busy: boolean;
  asking: boolean;
  cheers: number;
  prize: string;
  wrong: string | null;
  hint: string | null;
  sticker: string;
  sleepy: boolean;
  tried: string[];
  open: number[];
  matched: number[];
  cardHint: number | null;
  placed: number[];
  misfit: number | null;
  tileHint: number | null;
}>();
const emit = defineEmits<{ leave: []; start: []; repeat: []; next: []; tap: [option: string]; turn: [at: number]; put: [at: number] }>();

/** How the monster fools around when it is fed the right word. */
const MOVES = ["hop", "spin", "wiggle"];

const dialog = ref<HTMLDialogElement | null>(null);
const go = ref<HTMLElement | null>(null);
const hinted = ref(false);
const fed = ref<string | null>(null);
/** The middle of what was tapped last: the joy flies from there. */
const from = ref({ x: 0, y: 0 });

const progress = computed(() => (props.phase === "won" ? 1 : props.count ? props.index / props.count : 0));
const met = computed(() => (props.step?.type === "meet" ? kidsItem(props.step.item) : null));
/** "A red car": once red is in place, the cars on offer are red as well. */
const sentenceColor = computed<KidsColor | null>(() => {
  if (props.step?.type !== "build" || props.slot === 0) return null;
  const first = props.step.sentence.slots[0];
  return KIDS_COLORS.find((color) => first === `color-${color}`) ?? null;
});

/** The picture is shown, its word is to be found. */
const inWords = computed(() => props.step?.type === "find" && props.step.cue === "picture");
const arrangedColor = computed(() => {
  const step = props.step;
  return step?.type === "arrange" ? (KIDS_COLORS.find((color) => step.pictures[0] === `color-${color}`) ?? null) : null;
});

const faceUp = (at: number): boolean => props.open.includes(at) || props.matched.includes(at);

function answerAt(event: MouseEvent, answer: () => void): void {
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
  if (!props.busy) from.value = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  answer();
}

function choose(id: string): void {
  if (props.busy) return;
  fed.value = id;
  emit("tap", id);
}

// The last answer must not frame the same picture when the next question brings it back.
watch(
  () => [props.phase, props.index, props.slot],
  () => (fed.value = null),
);

let hintTimer: ReturnType<typeof setTimeout> | undefined;
watch(hinted, (now) => {
  clearTimeout(hintTimer);
  if (now) hintTimer = setTimeout(() => (hinted.value = false), 3000);
});
watch(
  () => props.phase,
  async (now) => {
    if (now !== "won") return;
    await nextTick();
    go.value?.focus({ preventScroll: true });
  },
);

// A swipe back is a child's most common accident: it uses up this spare history entry, not the page.
const guard = (): void => openAddress(window.location.href);
onMounted(() => {
  // Fetched ahead, or the first party would begin without its pictures.
  for (const name of KIDS_TREATS) new Image().src = `/kids/pictures/${name}.svg`;
  dialog.value?.showModal();
  guard();
  window.addEventListener("popstate", guard);
});
onBeforeUnmount(() => {
  clearTimeout(hintTimer);
  window.removeEventListener("popstate", guard);
  window.history.back();
});
</script>

<style scoped>
/* Safari scrolls the page behind an open dialog. */
:global(html:has(dialog.stage[open])) {
  overflow: hidden;
}
.stage {
  outline: none;
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100dvh;
  max-width: none;
  max-height: none;
  /* The page's vertical rhythm (space-y) would push the cover down. */
  margin: 0 !important;
  border: 0;
  overflow: hidden;
  color: var(--color-ink);
  background: var(--color-scene-sky-low);
  padding: max(1rem, env(safe-area-inset-top)) max(1rem, env(safe-area-inset-right)) max(1rem, env(safe-area-inset-bottom)) max(1rem, env(safe-area-inset-left));
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  /* One size for every picture to tap: two across a phone, three across anything wider. */
  --tile: clamp(6.5rem, min(40vw, 24dvh), 15rem);
  --slot: 4rem;
  --text: 30px;
}
.stage-text {
  font-size: var(--text);
  font-weight: 700;
  line-height: 1.3;
}
.scene-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-evenly;
  gap: 0.75rem;
}
.monster {
  position: relative;
  height: clamp(5rem, 20dvh, 13rem);
  flex-shrink: 0;
}
/* A layer of its own for all that moves, before, during and after: a tile that joins the page again when its animation
   ends leaves scraps of its edge behind in Safari, as thin frames where a word or a picture was. */
.tile,
.piece,
.monster > *,
.go,
.sticker,
.prize {
  will-change: transform;
}
.tile {
  background: var(--color-surface);
  border-radius: 28px;
  transition:
    transform 0.15s,
    opacity 0.15s;
}
.tile:active {
  transform: scale(0.94);
}
.meet {
  padding: 1.25rem 1.5rem;
  max-width: 100%;
  animation: pop 0.35s;
}
.meet-picture {
  width: calc(var(--tile) * 0.95);
  height: calc(var(--tile) * 0.95);
}
.tiles {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 1rem;
}
.choice-tile {
  display: block;
  width: var(--tile);
  height: var(--tile);
  padding: calc(var(--tile) * 0.12);
  animation: pop 0.35s;
}
.wrong {
  animation: wobble 0.4s 2;
}
.tried {
  opacity: 0.35;
}
.back {
  background: var(--color-primary);
  color: var(--color-candy-yellow);
}
/* Six cards, three in a row. */
.tiles.cards {
  --tile: min(28vw, 24dvh, 26rem);
  display: grid;
  grid-template-columns: repeat(3, auto);
  gap: 0.5rem;
}
/* A card with a word on it is wider than high; two in a row on a phone, so the longest word stays readable. */
.tiles.cards.written {
  --card: 42vw;
  grid-template-columns: repeat(2, auto);
}
.written .choice-tile {
  width: var(--card);
  height: max(5.5rem, 15dvh);
  padding: 0.5rem;
}
.card-word {
  display: grid;
  place-items: center;
  height: 100%;
  font-size: min(var(--text), calc(var(--card) * 1.35 / var(--letters)));
  font-weight: 700;
}
.word-tile {
  width: auto;
  min-width: 8rem;
  height: auto;
  min-height: 4.5rem;
  padding: 0.5rem 1.25rem;
  font-size: var(--text);
  font-weight: 700;
}
.cue-picture {
  width: min(var(--tile), 18dvh);
  height: min(var(--tile), 18dvh);
}
.arranged {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  max-width: 100%;
}
.pieces {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.5rem;
  font-size: var(--text);
  font-weight: 700;
  line-height: 1.3;
}
.pieces.spelled {
  flex-wrap: nowrap;
  gap: 0.25rem;
}
.gap {
  min-width: 2.4rem;
  padding: 0.25rem 0.5rem;
  border-bottom: 4px solid var(--color-control-line);
  text-align: center;
}
.spelled .gap {
  padding-inline: 0;
}
.gap.current {
  border-color: var(--color-primary);
}
.piece {
  min-width: 4rem;
  min-height: 4rem;
  padding: 0.5rem 1rem;
  border-radius: 20px;
  background: var(--color-surface);
}
.piece.used {
  visibility: hidden;
}
/* The whole tile changes colour, with no frame around it: a frame looked like something left over from another picture.
   Pale in both themes, so a picture and candy-ink stay clear on it. */
.right {
  background: color-mix(in srgb, var(--color-kids-green) 35%, white);
  color: var(--color-candy-ink);
}
.other {
  opacity: 0.35;
}
.tiles:not(.cards) .right {
  transform: scale(1.06);
}
.hint {
  background: color-mix(in srgb, var(--color-candy-yellow) 45%, white);
  color: var(--color-candy-ink);
  animation: bounce 0.8s infinite;
}
.sentence {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0.5rem 0.75rem;
  max-width: 100%;
  padding: 0.75rem 1.25rem;
  border-radius: 28px;
  background: var(--color-surface);
}
.slot {
  width: var(--slot);
  height: var(--slot);
  padding: 0.25rem;
  border: 3px dashed var(--color-control-line);
  border-radius: 16px;
}
.slot.current {
  border: 4px solid var(--color-primary);
}
.go {
  display: grid;
  place-items: center;
  width: 6rem;
  height: 6rem;
  flex-shrink: 0;
  padding-left: 0.4rem;
  border-radius: 9999px;
  background: var(--color-primary);
  color: var(--color-primary-fg);
  animation: bounce 1.6s infinite;
}
.go.small {
  width: 3.5rem;
  height: 3.5rem;
  padding-left: 0.2rem;
  background: var(--color-surface);
  color: var(--color-primary);
  animation: none;
}
.music {
  display: grid;
  place-items: center;
  width: 3rem;
  height: 3rem;
  flex-shrink: 0;
  border-radius: 9999px;
  background: var(--color-surface);
  color: var(--color-ink-muted);
}
/* Off is a line through the note, not a paler colour. */
.music > * {
  grid-area: 1 / 1;
}
.music[aria-pressed="false"]::after {
  content: "";
  grid-area: 1 / 1;
  width: 1.75rem;
  height: 3px;
  border-radius: 9999px;
  background: currentColor;
  transform: rotate(45deg);
}
/* For the grown-up beside the child: the one line on this screen to read. */
.goodnight {
  max-width: 100%;
  padding: 0.5rem 1.25rem;
  border-radius: 28px;
  background: var(--color-surface);
  font-size: 24px;
  font-weight: 600;
  text-align: center;
}
.sticker {
  width: min(60vw, 40dvh);
  height: min(60vw, 40dvh);
  animation: reveal 1.4s;
}
.prize {
  flex-shrink: 0;
  width: 3rem;
  height: 3rem;
  padding: 0.5rem;
  border-radius: 9999px;
  background: var(--color-surface);
  color: var(--color-primary);
  animation: bounce 2.4s infinite;
}
.prize > span {
  background: currentColor;
  mask: var(--picture) center / contain no-repeat;
}
.speaker {
  position: absolute;
  right: -2rem;
  bottom: 0;
  display: grid;
  place-items: center;
  width: 3rem;
  height: 3rem;
  border-radius: 9999px;
  background: var(--color-surface);
  color: var(--color-primary);
}
.hop {
  animation: hop 0.5s 2;
}
.spin {
  animation: spin 0.9s;
}
.wiggle {
  transform-origin: bottom;
  animation: wiggle 0.3s 3;
}
.endless {
  animation-iteration-count: infinite;
}
@keyframes hop {
  40% {
    transform: translateY(-14%) scale(0.96, 1.06);
  }
  90% {
    transform: scale(1.08, 0.92);
  }
}
@keyframes spin {
  to {
    transform: rotateY(360deg);
  }
}
@keyframes wiggle {
  25% {
    transform: rotate(-12deg);
  }
  75% {
    transform: rotate(12deg);
  }
}
/* The question comes from here, and here it can be heard again. */
.speaker.asking {
  background: var(--color-primary);
  color: var(--color-primary-fg);
  animation: bounce 0.6s infinite;
}
/* The outline from the way comes near and turns out to be the sticker. */
@keyframes reveal {
  from {
    transform: scale(0.3);
    filter: brightness(0);
  }
  50% {
    transform: scale(0.9);
    filter: brightness(0);
  }
  75% {
    transform: scale(1.12);
    filter: none;
  }
}
@keyframes pop {
  from {
    transform: scale(0.6);
    opacity: 0;
  }
  70% {
    transform: scale(1.06);
  }
}
@keyframes wobble {
  25% {
    transform: translateX(-8px);
  }
  75% {
    transform: translateX(8px);
  }
}
@keyframes bounce {
  50% {
    transform: scale(1.07);
  }
}
/* The smallest phones: what is to be read and tapped goes before the monster. */
@media (max-height: 600px) and (orientation: portrait) {
  .stage {
    --text: 24px;
  }
  .monster {
    height: 5rem;
  }
  .cue-picture {
    width: 14dvh;
    height: 14dvh;
  }
}
/* A tablet lies further from the eyes and has the room: everything grows with the screen, and three pictures stay in
   one row. */
@media (min-width: 600px) and (min-height: 600px) {
  .stage {
    --tile: min(40vw, 32dvh, 26rem);
    --slot: clamp(5rem, 11vmin, 8rem);
    --text: clamp(36px, 5.500vmin, 60px);
  }
  .tiles.three {
    --tile: min(28vw, 32dvh, 26rem);
  }
  .tiles.cards {
    --tile: min(28vw, 27dvh, 24rem);
    gap: 1rem;
  }
  .tiles.cards.written {
    --card: min(28vw, 24rem);
    grid-template-columns: repeat(3, auto);
  }
  .written .choice-tile {
    height: 20dvh;
  }
  .piece {
    min-width: 5.5rem;
    min-height: 5.5rem;
  }
  .monster {
    height: min(22dvh, 18rem);
  }
}
/* On its side: the monster on the left, what to tap beside it. */
@media (max-height: 480px) and (orientation: landscape) {
  .stage {
    --tile: clamp(6rem, min(20vw, 40dvh), 11rem);
  }
  .scene-body {
    flex-flow: row wrap;
    justify-content: center;
    column-gap: 2rem;
  }
  .monster {
    height: 6rem;
  }
  .tiles.cards {
    --tile: min(20vw, 32dvh);
  }
  .tiles.cards.written {
    --card: 20vw;
    grid-template-columns: repeat(3, auto);
  }
  .written .choice-tile {
    height: 32dvh;
  }
  /* Between the sticker and the monster, so all three stay in one row. */
  .goodnight {
    max-width: 30vw;
    font-size: 20px;
  }
  .pieces {
    max-width: 60vw;
  }
}
@media (max-height: 380px) and (orientation: landscape) {
  .stage {
    --text: 24px;
  }
  .pieces {
    max-width: 68vw;
  }
}
</style>
