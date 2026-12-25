<template>
  <div class="space-y-4">
    <!-- Pointer only: the list below holds the same words as real buttons for a keyboard or a screen reader. -->
    <PhotoStage ref="photoStage" :url="photo.url" :class="{ 'cursor-pointer': printed.length > 0 }" @tap="onTap">
      <template v-for="word in marked" :key="word.id">
        <span class="absolute rounded-sm before:absolute before:inset-0 before:rounded-sm before:opacity-25 before:content-['']" :class="word.selected || word.saved ? 'ring-2 ring-primary before:bg-primary' : 'ring-2 ring-hue-yellow before:bg-hue-yellow'" :style="boxStyle(word.box)" />
        <span
          :ref="(el) => setLabel(word.id, el)"
          class="absolute left-0 top-0 whitespace-nowrap rounded-md px-1.5 text-sm font-semibold shadow-card"
          :class="word.selected || word.saved ? 'bg-primary text-primary-fg' : 'bg-surface text-ink'"
          :style="labelStyle(word.id)"
        >{{ word.translation }}</span>
      </template>
    </PhotoStage>

    <MonsterLoader v-if="reading" inline :label="t('web.photo.reading')" />
    <LimitNotice v-if="limit" :reason="limit.reason" :reset-at="limit.resetAt" />
    <p v-else-if="errorKey" role="alert" class="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t(errorKey) }}</p>

    <template v-if="words.length > 0">
      <p class="text-base text-ink-muted" role="status">{{ t(locating ? "web.photo.locating" : "web.photo.hint") }}</p>
      <ul class="flex flex-wrap gap-2">
        <li v-for="word in words" :key="word.id" class="min-w-0">
          <ToggleChip class="min-h-11 max-w-full text-left" :pressed="word.selected || word.saved" :disabled="word.saved || saving || !canSave" @click="toggle(word)">
            <span class="min-w-0 break-words">{{ word.text }} <span class="font-normal">{{ word.translation }}</span></span>
          </ToggleChip>
        </li>
      </ul>
      <p v-if="!canSave" class="text-sm text-ink-muted">{{ t("web.photo.cannotSave") }}</p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from "vue";
import { ApiError, api } from "../lib/api";
import { t } from "../lib/i18n";
import { type Box, findPrinted, type PrintedWord, placeLabels, plainWord, wordAt } from "../lib/photo-match";
import { readPhoto } from "../lib/photo-ocr";
import { boxStyle } from "../lib/photo-overlay";
import type { PreparedPhoto } from "../lib/photo-prepare";
import { toast } from "../lib/toast";
import LimitNotice from "./LimitNotice.vue";
import MonsterLoader from "./MonsterLoader.vue";
import PhotoStage from "./PhotoStage.vue";
import ToggleChip from "./ToggleChip.vue";

/** One photo for the component's whole life: another photo is another component. */
const props = defineProps<{ photo: PreparedPhoto }>();

interface ShownWord {
  id: number;
  text: string;
  translation: string;
  sourceLang: string;
  box: Box | null;
  selected: boolean;
  saved: boolean;
}

/** How far from a printed word a fingertip may land, in pixels. */
const TAP_REACH = 16;
const PARALLEL_SAVES = 3;

const photoStage = useTemplateRef<InstanceType<typeof PhotoStage>>("photoStage");
const stage = computed(() => photoStage.value?.stage ?? null);
const reading = ref(true);
const locating = ref(false);
const saving = ref(false);
const canSave = ref(true);
const pageLang = ref("");
const words = ref<ShownWord[]>([]);
const printed = ref<PrintedWord[]>([]);
const limit = ref<{ reason: "plan"; resetAt?: string } | null>(null);
const errorKey = ref<string | null>(null);
// An answer that comes after the sheet has closed is dropped.
let gone = false;
let nextId = 0;

const chosen = computed(() => words.value.filter((word) => word.selected && !word.saved));
const marked = computed(() => words.value.filter((word): word is ShownWord & { box: Box } => word.box !== null));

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
    words.value = found.words.map((word) => shown(word.text, word.translation, found.sourceLang, null));
  } catch (err) {
    showError(err);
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
    for (const word of words.value) word.box = findPrinted(word.text, places)?.box ?? null;
  } catch (err) {
    console.warn("photo reader failed", err);
  } finally {
    locating.value = false;
  }
});

function shown(text: string, translation: string, sourceLang: string, box: Box | null): ShownWord {
  return { id: nextId++, text, translation, sourceLang, box, selected: false, saved: false };
}

function toggle(word: ShownWord): void {
  if (!word.saved && !saving.value && canSave.value) word.selected = !word.selected;
}

const lookingUp = new Set<string>();

async function onTap(event: MouseEvent): Promise<void> {
  const area = stage.value?.getBoundingClientRect();
  if (!area) return;
  const hit = wordAt({ x: event.clientX - area.left, y: event.clientY - area.top }, printed.value, area, TAP_REACH);
  if (!hit) return;
  const key = plainWord(hit.text);
  const known = words.value.find((word) => word.box === hit.box || plainWord(word.text) === key);
  if (known) return toggle(known);
  if (lookingUp.has(key)) return;

  lookingUp.add(key);
  clearNotices();
  try {
    const found = await api.photoLookup(hit.text, pageLang.value);
    if (gone) return;
    const word = shown(found.text, found.translation, found.sourceLang, hit.box);
    word.selected = canSave.value;
    words.value.push(word);
  } catch (err) {
    showError(err);
  } finally {
    lookingUp.delete(key);
  }
}

async function save(): Promise<void> {
  clearNotices();
  saving.value = true;
  const queue = [...chosen.value];
  let count = 0;
  const worker = async () => {
    // A reached limit stops the rest: every one of them would be refused the same way.
    for (let word = queue.shift(); word && !limit.value; word = queue.shift()) {
      try {
        await api.photoSave(word.text, word.sourceLang);
        word.saved = true;
        word.selected = false;
        count++;
      } catch (err) {
        showError(err);
      }
    }
  };
  await Promise.all(Array.from({ length: PARALLEL_SAVES }, worker));
  saving.value = false;
  if (count > 0) toast(t("web.photo.saved", { count }));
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

function layOut(): void {
  const area = stage.value;
  if (!area) return;
  // The learner's own choice first: where two translations fight for a place, the chosen word keeps it.
  const order = [...marked.value].sort((a, b) => Number(b.selected || b.saved) - Number(a.selected || a.saved));
  const placed = placeLabels(
    order.map((word) => {
      const el = labels.get(word.id);
      return { box: word.box, size: { width: el?.offsetWidth ?? 0, height: el?.offsetHeight ?? 0 } };
    }),
    { width: area.clientWidth, height: area.clientHeight },
  );
  spots.value = new Map(order.flatMap((word, i) => (placed[i] ? [[word.id, placed[i]] as const] : [])));
}

watch(marked, () => void nextTick(layOut), { deep: true });
const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(layOut);
watch(stage, (el, before) => {
  if (before) resize?.unobserve(before);
  if (el) resize?.observe(el);
});
onBeforeUnmount(() => {
  gone = true;
  resize?.disconnect();
});

defineExpose({ reading, saving, canSave, pageLang, words, chosen, save });
</script>
