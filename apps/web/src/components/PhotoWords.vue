<template>
  <div class="space-y-4" :data-words-found="printed.length > 0">
    <!-- Pointer only: the list below holds the same words as real buttons for a keyboard or a screen reader. -->
    <PhotoStage ref="photoStage" :url="photo.url" class="select-none" :class="{ 'cursor-pointer': printed.length > 0 }" @tap="onTap" @pointerdown.capture="onFinger" @pointerdown="onPress" @pointermove="onSweep" @pointerup="onRelease" @pointercancel="onSweepLost">
      <template v-for="mark in marks" :key="mark.id">
        <span v-for="(box, line) in mark.boxes" :key="line" class="absolute rounded-sm before:absolute before:inset-0 before:rounded-sm before:content-['']" :class="mark.taken ? 'ring-2 ring-primary before:bg-primary before:opacity-30' : 'before:bg-hue-yellow before:opacity-30'" :style="boxStyle(box)" />
        <span
          v-if="mark.translation && (!active || mark.taken)"
          :ref="(el) => setLabel(mark.id, el)"
          class="absolute left-0 top-0 inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 text-sm font-semibold shadow-card"
          :class="mark.taken ? 'bg-primary text-primary-fg' : 'bg-surface text-ink'"
          :style="labelStyle(mark.id)"
        ><Check v-if="mark.taken" class="size-3.5" />{{ mark.translation }}</span>
      </template>
      <PhotoHandles v-if="held" :boxes="held" :stage="stage" @drag="onHandle" @drop="screen.drop" @cancel="screen.letGo" />
    </PhotoStage>

    <MonsterLoader v-if="reading" inline :label="t('web.photo.reading')" />
    <LimitNotice v-if="limit" :reason="limit.reason" :reset-at="limit.resetAt" />
    <p v-else-if="errorKey" role="alert" class="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t(errorKey) }}</p>

    <template v-if="list.length > 0">
      <PhotoPick v-if="active" class="z-20 [@media(min-height:500px)]:sticky [@media(min-height:500px)]:bottom-0" :text="draft ? rangeText(printed, draft) : active.text" :translation="draft ? '…' : active.translation" :lang="active.sourceLang" :before="neighbour(state, 'before')" :after="neighbour(state, 'after')" @add="screen.add" />
      <p v-else class="text-base text-ink-muted" role="status">
        {{ t(locating ? "web.photo.locating" : "web.photo.hint") }}
        <template v-if="printed.length > 0">{{ t("web.photo.hintPhrase") }}</template>
      </p>
      <ul class="flex flex-wrap gap-2">
        <li v-for="word in list" :key="word.id" class="min-w-0">
          <ToggleChip class="min-h-11 max-w-full text-left" :pressed="word.selected || word.saved" :disabled="word.saved || !canSave" @click="screen.toggle(word.id)">
            <span class="min-w-0 break-words">{{ word.text }} <span class="font-normal">{{ word.translation }}</span></span>
          </ToggleChip>
        </li>
      </ul>
      <p v-if="!canSave" class="text-sm text-ink-muted">{{ t("web.photo.cannotSave") }}</p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { Check } from "lucide-vue-next";
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from "vue";
import { activeBoxes, activeWord, neighbour, photoMarks, type PhotoWords, tappableWords } from "../client/photo-words";
import type { Photo } from "../client/ports";
import { placeLabels, wordAt } from "../lib/photo-match";
import { boxStyle } from "../lib/photo-overlay";
import { type PlacedWord, rangeText } from "../lib/photo-selection";
import { t } from "../vue/i18n";
import { fieldsOf } from "../vue/use-screen";
import { useStore } from "../vue/use-store";
import LimitNotice from "./LimitNotice.vue";
import MonsterLoader from "./MonsterLoader.vue";
import PhotoHandles from "./PhotoHandles.vue";
import PhotoPick from "./PhotoPick.vue";
import PhotoStage from "./PhotoStage.vue";
import ToggleChip from "./ToggleChip.vue";

/** One photo for the component's whole life: another photo is another component. */
const props = defineProps<{ photo: Pick<Photo, "url">; words: PhotoWords }>();

/** How far from a printed word a fingertip may land, in pixels. */
const TAP_REACH = 16;
/** The second tap of a double tap takes the word too: it must not put it back, nor take the word beside it. */
const DOUBLE_TAP_MS = 400;
const DOUBLE_TAP_REACH = 24;

const screen = props.words;
const state = useStore(screen);
const { reading, locating, canSave, words: list, printed, activeId, draft, limit, errorKey } = fieldsOf(screen);
const active = computed(() => activeWord(state.value));
const held = computed(() => activeBoxes(state.value));
const marks = computed(() => photoMarks(state.value));

const photoStage = useTemplateRef<InstanceType<typeof PhotoStage>>("photoStage");
const stage = computed(() => photoStage.value?.stage ?? null);

// ── Fingers and the mouse ──

type Point = { x: number; y: number };
type Spot = Pick<MouseEvent, "clientX" | "clientY">;

/** The place in the list of the printed word at a point of the photo. */
function indexNear(point: Point, words: readonly PlacedWord[], reach: number): number | null {
  const area = stage.value?.getBoundingClientRect();
  const hit = area && wordAt(point, words, area, reach);
  return hit ? printed.value.indexOf(hit) : null;
}

function indexAt({ clientX, clientY }: Spot, words: readonly PlacedWord[] = tappableWords(state.value), reach = TAP_REACH): number | null {
  const area = stage.value?.getBoundingClientRect();
  return area ? indexNear({ x: clientX - area.left, y: clientY - area.top }, words, reach) : null;
}

// A phone moves the click of a finger to the nearest thing to press, here a handle, and small print has another word
// there. Where the finger really came down is told only by its pointerdown.
let finger = { clientX: 0, clientY: 0, onHandle: false };

function onFinger(event: PointerEvent): void {
  const { clientX, clientY, target } = event;
  finger = { clientX, clientY, onHandle: (target as Element).closest("[data-handle]") !== null };
}

let lastTap = { clientX: 0, clientY: 0, at: Number.NEGATIVE_INFINITY };

function onTap(event: MouseEvent): void {
  if (swept) {
    swept = false;
    return;
  }
  const { clientX, clientY, onHandle } = finger;
  const near = Math.hypot(clientX - lastTap.clientX, clientY - lastTap.clientY) < DOUBLE_TAP_REACH;
  const again = near && event.timeStamp - lastTap.at < DOUBLE_TAP_MS;
  lastTap = { clientX, clientY, at: event.timeStamp };
  if (!again) screen.tap(indexAt(finger), onHandle);
}

// A mouse sweeps over the words themselves; a finger there scrolls the photo, and has the handles.
let pressed: { index: number; x: number; y: number } | null = null;
let swept = false;
const SWEEP_AFTER = 6;

function onPress(event: PointerEvent): void {
  swept = false;
  if (event.pointerType !== "mouse" || event.button !== 0 || (event.target as HTMLElement).closest("button")) return;
  const index = indexAt(event);
  pressed = index === null ? null : { index, x: event.clientX, y: event.clientY };
}

function onSweep(event: PointerEvent): void {
  if (!pressed || (!draft.value && Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) < SWEEP_AFTER)) return;
  // Held on to, or a button let go outside the photo would never be heard of.
  if (!draft.value) (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  const index = indexAt(event, printed.value, Number.POSITIVE_INFINITY);
  if (index !== null) screen.stretch(pressed.index, index);
}

function onRelease(): void {
  if (pressed && draft.value) {
    // The click that ends the sweep, where the browser sends one, is no tap.
    swept = true;
    setTimeout(() => (swept = false), 50);
    screen.drop();
  }
  onSweepLost();
}

function onSweepLost(): void {
  pressed = null;
  screen.letGo();
}

function onHandle(side: "start" | "end", point: Point): void {
  const index = indexNear(point, printed.value, Number.POSITIVE_INFINITY);
  if (index !== null) screen.drag(side, index);
}

// ── The marks on the photo ──

const labels = new Map<number, HTMLElement>();
const spots = ref(new Map<number, { x: number; y: number }>());

function setLabel(id: number, el: unknown): void {
  if (el instanceof HTMLElement) labels.set(id, el);
  else labels.delete(id);
}

// Hidden until measured: the place depends on how wide the translation came out.
function labelStyle(id: number) {
  const spot = spots.value.get(id);
  return spot ? { transform: `translate(${spot.x}px, ${spot.y}px)` } : { visibility: "hidden" as const };
}

const rank = (mark: { id: number; taken: boolean }) => Number(mark.taken) + Number(mark.id === activeId.value);

function layOut(): void {
  const area = stage.value;
  if (!area) return;
  // The learner's own choice first: where two translations fight for a place, the chosen word keeps it.
  const order = marks.value.filter(({ id }) => labels.has(id)).sort((a, b) => rank(b) - rank(a));
  const placed = placeLabels(
    order.map((mark) => {
      const el = labels.get(mark.id);
      // Under the selection are its handles.
      return { box: mark.boxes[0]!, onlyAbove: mark.id === activeId.value, size: { width: el?.offsetWidth ?? 0, height: el?.offsetHeight ?? 0 } };
    }),
    { width: area.clientWidth, height: area.clientHeight },
  );
  spots.value = new Map(order.flatMap((mark, i) => (placed[i] ? [[mark.id, placed[i]] as const] : [])));
}

watch(marks, () => void nextTick(layOut));
const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(layOut);
watch(stage, (el, before) => {
  if (before) resize?.unobserve(before);
  if (el) resize?.observe(el);
});
onBeforeUnmount(() => resize?.disconnect());
</script>
