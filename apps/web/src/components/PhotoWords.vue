<template>
  <button
    v-if="access !== 'off'"
    type="button"
    class="grid size-11 shrink-0 place-items-center rounded-full text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-60"
    :aria-label="name"
    :title="name"
    :disabled="disabled"
    @click="locked ? showPlansFor(locked) : picker?.click()"
  >
    <Camera :class="['size-5', locked && 'opacity-60']" aria-hidden="true" />
  </button>
  <!-- No `capture`: a phone then offers both the camera and the photos already taken. -->
  <input ref="picker" type="file" accept="image/*" class="hidden" tabindex="-1" aria-hidden="true" @change="onPicked" />

  <BottomSheet :open="open" panel-class="sm:max-w-3xl" @close="close">
    <template #title>{{ t("web.photo.open") }}</template>
    <div class="space-y-4">
      <div v-if="photoUrl" class="relative overflow-hidden rounded-xl border border-line">
        <div class="max-h-[50dvh] overflow-auto overscroll-contain">
          <!-- Pointer only: the list below holds the same words as real buttons for a keyboard or a screen reader. -->
          <div ref="stage" class="relative" :class="[zoomed ? 'w-[200%]' : 'w-full', { 'cursor-pointer': printed.length > 0 }]" @click="onTap">
            <img :src="photoUrl" :alt="t('web.photo.alt')" class="block w-full" draggable="false" />
            <div aria-hidden="true">
              <template v-for="word in marked" :key="word.id">
                <span class="absolute rounded-sm before:absolute before:inset-0 before:rounded-sm before:opacity-25 before:content-['']" :class="word.selected || word.saved ? 'ring-2 ring-primary before:bg-primary' : 'ring-2 ring-hue-yellow before:bg-hue-yellow'" :style="boxStyle(word.box)" />
                <span
                  :ref="(el) => setLabel(word.id, el)"
                  class="absolute left-0 top-0 whitespace-nowrap rounded-md px-1.5 text-sm font-semibold shadow-card"
                  :class="word.selected || word.saved ? 'bg-primary text-primary-fg' : 'bg-surface text-ink'"
                  :style="labelStyle(word.id)"
                >{{ word.translation }}</span>
              </template>
            </div>
          </div>
        </div>
        <button
          type="button"
          class="btn-icon absolute bottom-2 right-2"
          :aria-label="t(zoomed ? 'web.photo.zoomOut' : 'web.photo.zoomIn')"
          :title="t(zoomed ? 'web.photo.zoomOut' : 'web.photo.zoomIn')"
          @click="zoomed = !zoomed"
        >
          <component :is="zoomed ? ZoomOut : ZoomIn" class="size-4" aria-hidden="true" />
        </button>
      </div>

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
    <template #footer>
      <div class="flex flex-wrap justify-end gap-2">
        <button type="button" class="btn-secondary min-h-11" :disabled="reading || saving" @click="picker?.click()">{{ t("web.photo.another") }}</button>
        <button v-if="canSave && words.length > 0" type="button" class="btn-primary min-h-11" :disabled="saving || chosen.length === 0" @click="save">
          {{ saving ? t("web.photo.saving") : t("web.photo.save", { count: chosen.length }) }}
        </button>
      </div>
    </template>
  </BottomSheet>
</template>

<script setup lang="ts">
import { Camera, ZoomIn, ZoomOut } from "lucide-vue-next";
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from "vue";
import { ApiError, api } from "../lib/api";
import { t } from "../lib/i18n";
import { featureAccess, needsPlan, showPlansFor } from "../lib/paid-features";
import { type Box, findPrinted, type PrintedWord, placeLabels, plainWord, wordAt } from "../lib/photo-match";
import { readPhoto } from "../lib/photo-ocr";
import { preparePhoto } from "../lib/photo-prepare";
import { toast } from "../lib/toast";
import BottomSheet from "./BottomSheet.vue";
import LimitNotice from "./LimitNotice.vue";
import MonsterLoader from "./MonsterLoader.vue";
import ToggleChip from "./ToggleChip.vue";

defineProps<{ disabled?: boolean }>();

const access = computed(() => featureAccess("photo"));
const locked = computed(() => needsPlan("photo"));
const name = computed(() => (locked.value ? `${t("web.photo.open")}. ${t("web.explore.locked")}` : t("web.photo.open")));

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

const picker = useTemplateRef<HTMLInputElement>("picker");
const stage = useTemplateRef<HTMLElement>("stage");
const open = ref(false);
const photoUrl = ref<string | null>(null);
const zoomed = ref(false);
const reading = ref(false);
const locating = ref(false);
const saving = ref(false);
const canSave = ref(true);
const pageLang = ref("");
const words = ref<ShownWord[]>([]);
const printed = ref<PrintedWord[]>([]);
const limit = ref<{ reason: "plan"; resetAt?: string } | null>(null);
const errorKey = ref<string | null>(null);
// Raised by every new photo and by closing: an answer about an older photo is dropped.
let round = 0;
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

function reset(): void {
  round++;
  clearNotices();
  photoUrl.value = null;
  words.value = [];
  printed.value = [];
  zoomed.value = false;
  reading.value = false;
  locating.value = false;
  canSave.value = true;
}

function close(): void {
  open.value = false;
  reset();
}

async function onPicked(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  // Cleared, so picking the same photo again is a change again.
  input.value = "";
  if (!file) return;
  reset();
  const mine = round;
  open.value = true;
  reading.value = true;

  let photo: Awaited<ReturnType<typeof preparePhoto>>;
  try {
    photo = await preparePhoto(file);
  } catch {
    if (mine !== round) return;
    reading.value = false;
    errorKey.value = "web.photo.badFile";
    return;
  }
  if (mine !== round) return;
  photoUrl.value = photo.url;

  try {
    const found = await api.photoWords(photo.jpeg);
    if (mine !== round) return;
    pageLang.value = found.sourceLang;
    canSave.value = found.canSave;
    words.value = found.words.map((word) => shown(word.text, word.translation, found.sourceLang, null));
  } catch (err) {
    if (mine === round) showError(err);
    return;
  } finally {
    if (mine === round) reading.value = false;
  }

  // The list is already usable; the marks on the photo join it when the device has found the words.
  locating.value = true;
  try {
    const places = await readPhoto(photo.canvas, pageLang.value);
    if (mine !== round) return;
    printed.value = places;
    for (const word of words.value) word.box = findPrinted(word.text, places)?.box ?? null;
  } catch (err) {
    console.warn("photo reader failed", err);
  } finally {
    if (mine === round) locating.value = false;
  }
}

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
  const mine = round;
  clearNotices();
  try {
    const found = await api.photoLookup(hit.text, pageLang.value);
    if (mine !== round) return;
    const word = shown(found.text, found.translation, found.sourceLang, hit.box);
    word.selected = canSave.value;
    words.value.push(word);
  } catch (err) {
    if (mine === round) showError(err);
  } finally {
    lookingUp.delete(key);
  }
}

async function save(): Promise<void> {
  clearNotices();
  saving.value = true;
  const mine = round;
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
        if (mine === round) showError(err);
      }
    }
  };
  await Promise.all(Array.from({ length: PARALLEL_SAVES }, worker));
  saving.value = false;
  if (count > 0) toast(t("web.photo.saved", { count }));
}

// ── The marks on the photo ──

const percent = (share: number) => `${share * 100}%`;
const boxStyle = (box: Box) => ({
  left: percent(box.x),
  top: percent(box.y),
  width: percent(box.width),
  height: percent(box.height),
});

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
onBeforeUnmount(() => resize?.disconnect());
</script>
