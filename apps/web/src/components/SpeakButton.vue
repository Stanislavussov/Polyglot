<template>
  <button
    v-if="gate.shown"
    type="button"
    :class="['btn-icon', small && '-my-1']"
    :aria-label="nameOf(t('web.audio.listenLabel', { text }))"
    :title="nameOf(t('web.audio.listen'))"
    :aria-busy="loading"
    @click="press(play)"
  >
    <LoaderCircle v-if="loading" :class="[ICON, 'animate-spin']" aria-hidden="true" />
    <Volume2 v-else :class="[ICON, gate.gem && 'opacity-60']" aria-hidden="true" />
  </button>
</template>

<script setup lang="ts">
import { ApiError } from "../lib/api-error";
import { LoaderCircle, Volume2 } from "lucide-vue-next";
import { ref } from "vue";
import { api } from "../platform/api";
import { t } from "../vue/i18n";
import { type PaidFeatureEmits, type PaidFeatureProps, usePaidFeature } from "../vue/paid-features";

// `small` sits inside a line of text (a translation row): the same 36px button as every card button, its margin
// trimmed so the line does not grow.
// `pickItemId` speaks a word picker item that is not in the dictionary yet; `saveToken` a translation not saved yet;
// `starterId` a ready-made word of the word game; `dayWordId` the word of the day;
// `expressionToken` an expression from the feed; `lockTextId` a sentence or a word of "Crack the code".
const props = defineProps<PaidFeatureProps & { entryId?: number; pickItemId?: number; saveToken?: string; starterId?: string; dayWordId?: number; expressionToken?: string; lockTextId?: string; lang: string; text: string; small?: boolean }>();
const ICON = "size-4";
/** A message key for the card to show; the button itself has no room for text. */
const emit = defineEmits<PaidFeatureEmits & { notice: [key: string] }>();
const { gate, nameOf, press } = usePaidFeature("pronunciation", () => props.access, (id) => emit("locked", id));

// Replaying a word must not pay for synthesis again: each button fetches its audio once.
const urls = new Map<string, string>();

const loading = ref(false);

async function audioUrl(): Promise<string> {
  const pick = props.pickItemId;
  const token = props.saveToken;
  const starter = props.starterId;
  const dayWord = props.dayWordId;
  const expression = props.expressionToken;
  const lockText = props.lockTextId;
  const key = lockText !== undefined ? `lock:${lockText}` : expression !== undefined ? `expression:${expression}` : dayWord !== undefined ? `day:${dayWord}:${props.lang}` : starter !== undefined ? `starter:${starter}:${props.lang}` : pick !== undefined ? `pick:${pick}` : token !== undefined ? `token:${token}:${props.lang}` : `${props.entryId}:${props.lang}`;
  const known = urls.get(key);
  if (known) return known;
  const entry = props.entryId;
  const audio =
    lockText !== undefined
      ? api.lockAudio(lockText)
      : expression !== undefined
        ? api.expressionAudio(expression)
        : dayWord !== undefined
          ? api.wordOfDayAudio(dayWord, props.lang)
          : starter !== undefined
            ? api.starterAudio(starter, props.lang)
            : pick !== undefined
              ? api.pickAudio(pick)
              : entry !== undefined
                ? api.audio(entry, props.lang)
                : token !== undefined
                  ? api.translateAudio(token, props.lang)
                  : null;
  if (!audio) throw new Error("SpeakButton needs entryId, pickItemId, saveToken, starterId, dayWordId, expressionToken or lockTextId");
  const url = URL.createObjectURL(await audio);
  urls.set(key, url);
  return url;
}

function noticeFor(error: unknown): string {
  if (error instanceof ApiError && error.code === "too_long") return "web.audio.tooLong";
  return "web.audio.failed";
}

async function play(): Promise<void> {
  if (loading.value) return;
  loading.value = true;
  try {
    await new Audio(await audioUrl()).play();
  } catch (error) {
    // The plan ended while the card stood open.
    if (error instanceof ApiError && error.code === "locked") emit("locked", "pronunciation");
    else emit("notice", noticeFor(error));
  } finally {
    loading.value = false;
  }
}
</script>
