<template>
  <!-- One quiet line in the row above the box, whose height is always held: it arrives late and moves nothing.
       The wrapper is a real element, so the page can hide the line with v-show. -->
  <div class="mr-auto min-w-0">
    <button
      v-if="word"
      type="button"
      aria-haspopup="dialog"
      class="state-layer flex min-h-11 max-w-full items-center gap-2 rounded-full px-3 text-left md:px-5"
      @click="show"
    >
      <LangFlag :code="word.lang" />
      <!-- On a phone the word goes under its label: beside it a longer word had no room. Two lines fill the height held. -->
      <span class="flex min-w-0 items-center gap-x-2 max-sm:flex-col max-sm:items-start">
        <span class="shrink-0 text-sm text-ink-muted max-sm:leading-5">{{ t("web.wordOfDay.title") }}</span>
        <span class="own-line max-w-full text-base font-semibold text-ink max-sm:text-sm max-sm:font-semibold max-sm:leading-5" :lang="word.lang">{{ word.text }}</span>
      </span>
    </button>

    <BottomSheet v-if="word" :open="open" @close="open = false">
      <template #title>{{ t("web.wordOfDay.title") }}</template>
      <div class="space-y-5">
        <div class="space-y-3">
          <div class="flex items-center gap-2">
            <LangBadge :code="word.lang" />
            <SpeakButton
              :day-word-id="word.id"
              :lang="word.lang"
              :text="word.text"
              :access="word.audio"
              @locked="showPlansFor"
              @notice="notice = $event"
            />
          </div>
          <WordHeadline as="h3" :text="word.text" :lang="word.lang" />
          <TranslationLines :lines="word.translations" />
        </div>
        <p class="text-base">
          <span class="font-semibold text-ink-muted">{{ t("web.translate.nativeMeaning") }}:</span> {{ word.meaning }}
        </p>
        <ExampleList :examples="[{ context: '', ...word.example }]" />
        <p v-if="notice" role="alert" class="rounded-2xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">{{ t(notice) }}</p>
      </div>
      <template #footer>
        <button v-if="state === 'saved'" type="button" class="btn-secondary w-full sm:w-auto" :disabled="pending" @click="change('remove')">
          <Trash2 class="size-4" aria-hidden="true" />{{ t("web.translate.removeFromDictionary") }}
        </button>
        <button v-else type="button" class="btn-primary w-full sm:w-auto" :disabled="pending" @click="change(state === 'removed' ? 'restore' : 'save')">
          <BookmarkPlus class="size-4" aria-hidden="true" />{{ t("web.translate.save") }}
        </button>
      </template>
    </BottomSheet>
  </div>
</template>

<script setup lang="ts">
import { BookmarkPlus, Trash2 } from "lucide-vue-next";
import { onMounted, ref } from "vue";
import { api } from "../lib/api";
import { t } from "../lib/i18n";
import type { SaveState } from "../lib/save-button";
import { toast } from "../lib/toast";
import type { WordOfDay } from "../lib/types";
import BottomSheet from "./BottomSheet.vue";
import ExampleList from "./ExampleList.vue";
import LangBadge from "./LangBadge.vue";
import LangFlag from "./LangFlag.vue";
import { showPlansFor } from "../lib/paid-features";
import SpeakButton from "./SpeakButton.vue";
import TranslationLines from "./word/TranslationLines.vue";
import WordHeadline from "./word/WordHeadline.vue";

const word = ref<WordOfDay | null>(null);
const open = ref(false);
const state = ref<SaveState>("unsaved");
const pending = ref(false);
const notice = ref<string | null>(null);

onMounted(async () => {
  try {
    word.value = (await api.wordOfDay()).word;
    if (word.value?.entryId != null) state.value = "saved";
  } catch {
    // An extra, not the page's job: without it the translator is whole, so nothing is said.
  }
});

function show(): void {
  notice.value = null;
  open.value = true;
}

async function change(action: "save" | "remove" | "restore"): Promise<void> {
  const current = word.value;
  if (!current || pending.value) return;
  pending.value = true;
  notice.value = null;
  try {
    if (action === "save") current.entryId = (await api.saveWordOfDay(current.id, current.lang)).entryId;
    else if (current.entryId !== null) await (action === "remove" ? api.removeEntry(current.entryId) : api.restoreEntry(current.entryId));
    state.value = action === "remove" ? "removed" : "saved";
    toast(t(action === "remove" ? "web.translate.removed" : "web.translate.savedToDictionary"));
  } catch {
    notice.value = "web.common.error";
  } finally {
    pending.value = false;
  }
}
</script>
