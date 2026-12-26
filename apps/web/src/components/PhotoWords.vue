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
      <PhotoHandles v-if="activeBoxes" :boxes="activeBoxes" :stage="stage" @drag="onHandle" @drop="dropHandle" @cancel="endDrag" />
    </PhotoStage>

    <MonsterLoader v-if="reading" inline :label="t('web.photo.reading')" />
    <LimitNotice v-if="limit" :reason="limit.reason" :reset-at="limit.resetAt" />
    <p v-else-if="errorKey" role="alert" class="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t(errorKey) }}</p>

    <template v-if="words.length > 0">
      <PhotoPick v-if="active" class="z-20 [@media(min-height:500px)]:sticky [@media(min-height:500px)]:bottom-0" :text="draft ? rangeText(printed, draft) : active.text" :translation="draft ? '…' : active.translation" :lang="active.sourceLang" :before="neighbour('before')" :after="neighbour('after')" @add="addNeighbour" />
      <p v-else class="text-base text-ink-muted" role="status">
        {{ t(locating ? "web.photo.locating" : "web.photo.hint") }}
        <template v-if="printed.length > 0">{{ t("web.photo.hintPhrase") }}</template>
      </p>
      <ul class="flex flex-wrap gap-2">
        <li v-for="word in words" :key="word.id" class="min-w-0">
          <ToggleChip class="min-h-11 max-w-full text-left" :pressed="word.selected || word.saved" :disabled="word.saved || !canSave" @click="toggle(word)">
            <span class="min-w-0 break-words">{{ word.text }} <span class="font-normal">{{ word.translation }}</span></span>
          </ToggleChip>
        </li>
      </ul>
      <p v-if="!canSave" class="text-sm text-ink-muted">{{ t("web.photo.cannotSave") }}</p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { ApiError } from "../lib/api-error";
import { Check } from "lucide-vue-next";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from "vue";
import { api } from "../platform/api";
import { saveInBackground } from "../lib/background-saves";
import { t } from "../vue/i18n";
import { lookUp } from "../lib/photo-lookup";
import { findPrinted, placeLabels, plainWord, wordAt } from "../lib/photo-match";
import { readPhoto } from "../lib/photo-ocr";
import { boxStyle } from "../lib/photo-overlay";
import type { PreparedPhoto } from "../lib/photo-prepare";
import { extendTo, grownBy, hasLetters, overlaps, type PlacedWord, rangeBoxes, rangeText, sameRange, type WordRange } from "../lib/photo-selection";
import { toast } from "../vue/toast";
import LimitNotice from "./LimitNotice.vue";
import MonsterLoader from "./MonsterLoader.vue";
import PhotoHandles from "./PhotoHandles.vue";
import PhotoPick from "./PhotoPick.vue";
import PhotoStage from "./PhotoStage.vue";
import ToggleChip from "./ToggleChip.vue";

/** One photo for the component's whole life: another photo is another component. */
const props = defineProps<{ photo: PreparedPhoto }>();
/** The plan no longer has the words of a photo. */
const emit = defineEmits<{ locked: [] }>();

interface ShownWord {
  id: number;
  text: string;
  translation: string;
  sourceLang: string;
  /** Where it is printed; null until the device has found it, or when it cannot. */
  range: WordRange | null;
  /** Picked by the learner, not offered by the AI. */
  own: boolean;
  selected: boolean;
  saved: boolean;
}

/** How far from a printed word a fingertip may land, in pixels. */
const TAP_REACH = 16;
/** The second tap of a double tap takes the word too: it must not put it back, nor take the word beside it. */
const DOUBLE_TAP_MS = 400;
const DOUBLE_TAP_REACH = 24;
/** Words added one after another are translated once, together. */
const ADD_PAUSE_MS = 600;

const photoStage = useTemplateRef<InstanceType<typeof PhotoStage>>("photoStage");
const stage = computed(() => photoStage.value?.stage ?? null);
const reading = ref(true);
const locating = ref(false);
const canSave = ref(true);
const pageLang = ref("");
const words = ref<ShownWord[]>([]);
const printed = shallowRef<PlacedWord[]>([]);
/** A number is part of a phrase, but nothing to take by itself. */
const tappable = computed(() => printed.value.filter(({ text }) => hasLetters(text)));
const activeId = ref<number | null>(null);
/** The selection while its end is being dragged. */
const draft = ref<WordRange | null>(null);
const limit = ref<{ reason: "plan"; resetAt?: string } | null>(null);
const errorKey = ref<string | null>(null);
// An answer that comes after the sheet has closed is dropped.
let gone = false;
const SWEPT = -1;
let nextId = 0;

const chosen = computed(() => words.value.filter((word) => word.selected && !word.saved));
const active = computed(() => words.value.find((word) => word.id === activeId.value) ?? null);
const activeBoxes = computed(() => {
  const range = draft.value ?? active.value?.range;
  return range && active.value ? rangeBoxes(printed.value, range) : null;
});
const isTaken = (word: ShownWord) => word.selected || word.saved || word.id === activeId.value;

const marks = computed(() => {
  const swept = draft.value;
  const shown = words.value.flatMap((word) => {
    const held = swept !== null && word.id === activeId.value;
    return word.range && !held ? [{ id: word.id, range: word.range, taken: isTaken(word), translation: word.translation }] : [];
  });
  // The translation of a phrase still being chosen is not known yet.
  if (swept) shown.push({ id: SWEPT, range: swept, taken: true, translation: "" });
  const taken = shown.filter((mark) => mark.taken);
  return shown
    // A word offered inside a phrase the learner took is part of that phrase now.
    .filter((mark) => mark.taken || !taken.some((other) => overlaps(mark.range, other.range)))
    .map((mark) => ({ ...mark, boxes: rangeBoxes(printed.value, mark.range) }));
});

const ERRORS: Record<string, string> = {
  no_text: "web.photo.noText",
  no_languages: "web.translate.noLanguages",
  timeout: "web.photo.failed",
  photo_failed: "web.photo.failed",
  unknown_word: "web.photo.unknownWord",
  rejected: "web.photo.unknownWord",
  cannot_save: "web.photo.saveFailed",
};

function showError(err: unknown): void {
  if (err instanceof ApiError && err.code === "limit") {
    limit.value = { reason: "plan", resetAt: err.body.resetAt };
    return;
  }
  errorKey.value = (err instanceof ApiError && err.code && ERRORS[err.code]) || "web.common.error";
}

function clearNotices(): void {
  limit.value = null;
  errorKey.value = null;
}

onMounted(async () => {
  try {
    const found = await api.photoWords(props.photo.jpeg);
    if (gone) return;
    pageLang.value = found.sourceLang;
    canSave.value = found.canSave;
    words.value = found.words.map((word) => shown(word.text, word.translation, found.sourceLang));
  } catch (err) {
    if (err instanceof ApiError && err.code === "feature_locked") emit("locked");
    else showError(err);
    return;
  } finally {
    reading.value = false;
  }

  // The list is already usable; the marks on the photo join it when the device has found the words.
  locating.value = true;
  try {
    const places = await readPhoto(props.photo.canvas, pageLang.value);
    if (gone) return;
    printed.value = places;
    for (const word of words.value) {
      const place = findPrinted(word.text, places);
      if (place) word.range = single(places.indexOf(place));
    }
  } catch (err) {
    console.warn("photo reader failed", err);
  } finally {
    locating.value = false;
  }
});

const single = (index: number): WordRange => ({ from: index, to: index });

function shown(text: string, translation: string, sourceLang: string): ShownWord {
  return { id: nextId++, text, translation, sourceLang, range: null, own: false, selected: false, saved: false };
}

/** From the list. */
function toggle(word: ShownWord): void {
  if (word.saved || !canSave.value) return;
  word.selected = !word.selected;
  activeId.value = word.selected ? word.id : null;
}

// ── Taking words on the photo ──

/** Takes these printed words together: the word or phrase that is already here, else a new one. */
function take(range: WordRange, pause = 0): void {
  const text = rangeText(printed.value, range);
  if (!hasLetters(text)) return;
  const key = plainWord(text);
  clearNotices();
  let word = words.value.find((other) => (other.range && sameRange(other.range, range)) || plainWord(other.text) === key);
  if (!word) {
    words.value.push({ ...shown(text, "", pageLang.value), own: true });
    word = words.value.at(-1)!;
  }
  // The phrase takes the place of the pieces it covers, or both would be saved.
  const { id } = word;
  const covered = (other: ShownWord) => other.id !== id && !other.saved && other.range && overlaps(other.range, range);
  for (const other of words.value) if (covered(other)) other.selected = false;
  words.value = words.value.filter((other) => !(other.own && covered(other)));
  // Of a word printed twice, the one under the finger is marked.
  word.range = range;
  if (canSave.value && !word.saved) word.selected = true;
  activeId.value = word.id;
  if (!word.translation) void translate(word, pause);
}

/** The word being stretched turned out to be none: it goes when its handle is let go, not from under the finger. */
let refused: (() => void) | null = null;

function endDrag(): void {
  draft.value = null;
  refused?.();
  refused = null;
}

async function translate(word: ShownWord, pause: number): Promise<void> {
  const { text } = word;
  if (pause > 0) await new Promise((resolve) => setTimeout(resolve, pause));
  // Already part of a longer phrase.
  if (gone || !words.value.some((other) => other.id === word.id)) return;
  try {
    const found = await lookUp(text, pageLang.value);
    for (const other of words.value) if (other.text === text) Object.assign(other, { translation: found.translation, sourceLang: found.sourceLang });
  } catch (err) {
    if (gone) return;
    const letGo = () => {
      const before = words.value.length;
      words.value = words.value.filter((other) => other.text !== text || other.saved || other.translation);
      // Nobody waits for a phrase that has been changed since.
      if (words.value.length < before) showError(err);
    };
    if (draft.value && activeId.value === word.id) refused = letGo;
    else letGo();
  }
}

type Spot = Pick<MouseEvent, "clientX" | "clientY">;

function pointOn(event: Spot): { point: { x: number; y: number }; area: DOMRect } | null {
  const area = stage.value?.getBoundingClientRect();
  return area ? { point: { x: event.clientX - area.left, y: event.clientY - area.top }, area } : null;
}

function indexAt(event: Spot): number | null {
  const at = pointOn(event);
  const hit = at && wordAt(at.point, tappable.value, at.area, TAP_REACH);
  return hit ? printed.value.indexOf(hit) : null;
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
  if (again) return;

  const index = indexAt(finger);
  if (index === null) {
    activeId.value = null;
    return;
  }

  const covering = words.value.filter((word) => isTaken(word) && word.range && overlaps(word.range, single(index)));
  const word = covering.find(({ id }) => id === activeId.value) ?? covering[0];
  if (!word) return take(single(index));
  if (word.id !== activeId.value) {
    activeId.value = word.id;
    return;
  }
  if (onHandle) return;
  word.selected = false;
  activeId.value = null;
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
  const at = pointOn(event);
  const hit = at && wordAt(at.point, printed.value, at.area, Number.POSITIVE_INFINITY);
  if (hit) draft.value = extendTo(printed.value, pressed.index, printed.value.indexOf(hit));
}

function onRelease(): void {
  if (pressed && draft.value) {
    take(draft.value);
    // The click that ends the sweep, where the browser sends one, is no tap.
    swept = true;
    setTimeout(() => (swept = false), 50);
  }
  onSweepLost();
}

function onSweepLost(): void {
  pressed = null;
  endDrag();
}

function onHandle(side: "start" | "end", point: { x: number; y: number }): void {
  const range = active.value?.range;
  const area = stage.value?.getBoundingClientRect();
  const hit = range && area && wordAt(point, printed.value, area, Number.POSITIVE_INFINITY);
  if (hit) draft.value = extendTo(printed.value, side === "start" ? range.to : range.from, printed.value.indexOf(hit));
}

function dropHandle(): void {
  if (draft.value) take(draft.value);
  endDrag();
}

function neighbour(side: "before" | "after"): string | null {
  const range = active.value?.range;
  if (!range || !grownBy(printed.value, range, side)) return null;
  return rangeText(printed.value, single(side === "before" ? range.from - 1 : range.to + 1)) || null;
}

function addNeighbour(side: "before" | "after"): void {
  const range = active.value?.range;
  const grown = range && grownBy(printed.value, range, side);
  if (active.value && grown) take(grown, ADD_PAUSE_MS);
}

function save(): void {
  clearNotices();
  const batch = chosen.value;
  for (const word of batch) Object.assign(word, { saved: true, selected: false });
  activeId.value = null;
  toast(t("web.photo.saved", { count: batch.length }));
  saveInBackground(batch, (word, err) => {
    if (word.translation) Object.assign(word, { saved: false, selected: true });
    // No word after all.
    else words.value = words.value.filter(({ id }) => id !== word.id);
    showError(err);
  });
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
onBeforeUnmount(() => {
  gone = true;
  resize?.disconnect();
});

defineExpose({ reading, canSave, pageLang, words, chosen, save });
</script>
