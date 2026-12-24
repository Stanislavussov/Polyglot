<template>
  <!-- One quiet line in the row above the box, whose height is always held: it arrives late and moves nothing. -->
  <!-- The wrapper is a real element, so the page can hide the line with v-show: a popover root has none. -->
  <div class="mr-auto min-w-0">
    <GameWord
      v-if="word"
      :item="{ entryId: word.entryId, dayWordId: word.id, answer: word.text, clue: word.translation, clueLang: word.nativeLang }"
      :lang="word.lang"
      :audio="word.audio"
      :state="state"
      :pending="pending"
      :failed="failed"
      translation-shown
      @open="failed = false"
      @change="change"
    >
      <button type="button" class="state-layer flex min-h-11 max-w-full items-center gap-2 rounded-full px-3 text-left md:px-5">
        <LangFlag :code="word.lang" />
        <span class="shrink-0 text-sm text-ink-muted">{{ t("web.wordOfDay.title") }}</span>
        <span class="truncate text-base font-semibold text-ink" :lang="word.lang">{{ word.text }}</span>
      </button>
    </GameWord>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { api } from "../lib/api";
import { t } from "../lib/i18n";
import type { SaveState } from "../lib/save-button";
import { toast } from "../lib/toast";
import type { WordOfDay } from "../lib/types";
import GameWord from "./GameWord.vue";
import LangFlag from "./LangFlag.vue";

const word = ref<WordOfDay | null>(null);
const state = ref<SaveState>("unsaved");
const pending = ref(false);
const failed = ref(false);

onMounted(async () => {
  try {
    word.value = (await api.wordOfDay()).word;
    if (word.value?.entryId != null) state.value = "saved";
  } catch {
    // An extra, not the page's job: without it the translator is whole, so nothing is said.
  }
});

async function change(action: "save" | "remove" | "restore"): Promise<void> {
  const current = word.value;
  if (!current || pending.value) return;
  pending.value = true;
  failed.value = false;
  try {
    if (action === "save") current.entryId = (await api.saveWordOfDay(current.id, current.lang)).entryId;
    else if (current.entryId !== null) await (action === "remove" ? api.removeEntry(current.entryId) : api.restoreEntry(current.entryId));
    state.value = action === "remove" ? "removed" : "saved";
    toast(t(action === "remove" ? "web.translate.removed" : "web.translate.savedToDictionary"));
  } catch {
    failed.value = true;
  } finally {
    pending.value = false;
  }
}
</script>
