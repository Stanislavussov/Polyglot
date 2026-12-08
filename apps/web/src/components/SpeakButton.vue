<template>
  <button
    type="button"
    :class="['btn-secondary shrink-0 !rounded-full !p-0 !text-primary', small ? '-my-1.5 !min-h-0 size-8' : '!min-h-0 size-9']"
    :aria-label="t('web.audio.listenLabel', { text })"
    :title="access === 'locked' ? t('web.audio.locked') : t('web.audio.listen')"
    :aria-busy="loading"
    @click="play"
  >
    <Lock v-if="access === 'locked'" :class="ICON" aria-hidden="true" />
    <LoaderCircle v-else-if="loading" :class="[ICON, 'animate-spin']" aria-hidden="true" />
    <Volume2 v-else :class="ICON" aria-hidden="true" />
  </button>
</template>

<script setup lang="ts">
import { LoaderCircle, Lock, Volume2 } from "lucide-vue-next";
import { ref } from "vue";
import { ApiError, api } from "../lib/api";
import { t } from "../lib/i18n";
import type { AudioAccess } from "../lib/types";

// `small` sits inside a line of text (a translation row); the default is a headword's speaker.
// `pickItemId` speaks a word picker item that is not in the dictionary yet; `token`, a translated card not saved yet.
const props = defineProps<{
  entryId?: number;
  pickItemId?: number;
  token?: string;
  lang: string;
  text: string;
  access: AudioAccess;
  small?: boolean;
}>();
const ICON = "size-4";
/** A message key for the card to show; the button itself has no room for text. */
const emit = defineEmits<{ notice: [key: string] }>();

// Replaying a word must not pay for synthesis again: each button fetches its audio once.
const urls = new Map<string, string>();

const loading = ref(false);

async function audioUrl(): Promise<string> {
  const { pickItemId: pick, entryId: entry, token } = props;
  const key = token ?? (pick === undefined ? `${entry}:${props.lang}` : `pick:${pick}`);
  const known = urls.get(key);
  if (known) return known;
  const audio =
    token !== undefined
      ? api.translateAudio(token)
      : pick !== undefined
        ? api.pickAudio(pick)
        : entry !== undefined
          ? api.audio(entry, props.lang)
          : null;
  if (!audio) throw new Error("SpeakButton needs entryId, pickItemId or token");
  const url = URL.createObjectURL(await audio);
  urls.set(key, url);
  return url;
}

function noticeFor(error: unknown): string {
  if (error instanceof ApiError && error.code === "locked") return "web.audio.locked";
  if (error instanceof ApiError && error.code === "too_long") return "web.audio.tooLong";
  // A translated card's speaker outlives its signed text only for a week; a card reopened later says so.
  if (error instanceof ApiError && error.code === "invalid_token") return "web.audio.stale";
  return "web.audio.failed";
}

async function play(): Promise<void> {
  if (props.access === "locked") {
    emit("notice", "web.audio.locked");
    return;
  }
  if (loading.value) return;
  loading.value = true;
  try {
    await new Audio(await audioUrl()).play();
  } catch (error) {
    emit("notice", noticeFor(error));
  } finally {
    loading.value = false;
  }
}
</script>
