<template>
  <!-- One quiet line in the row above the box, whose height is always held: it arrives late and moves nothing.
       The wrapper is a real element, so the page can hide the line with v-show. -->
  <div class="mr-auto min-w-0">
    <button
      v-if="word"
      type="button"
      aria-haspopup="dialog"
      class="state-layer flex min-h-11 max-w-full items-center gap-2 rounded-full px-3 text-left md:px-5"
      @click="day.show"
    >
      <LangFlag :code="word.lang" />
      <span class="shrink-0 text-sm text-ink-muted">{{ t("web.wordOfDay.title") }}</span>
      <span class="truncate text-base font-semibold text-ink" :lang="word.lang">{{ word.text }}</span>
    </button>

    <BottomSheet v-if="word" :open="open" @close="day.close">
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
              @notice="day.showNotice"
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
        <button v-if="saved === 'saved'" type="button" class="btn-secondary w-full sm:w-auto" :disabled="pending" @click="day.change('remove')">
          <Trash2 class="size-4" aria-hidden="true" />{{ t("web.translate.removeFromDictionary") }}
        </button>
        <button v-else type="button" class="btn-primary w-full sm:w-auto" :disabled="pending" @click="day.change(saved === 'removed' ? 'restore' : 'save')">
          <BookmarkPlus class="size-4" aria-hidden="true" />{{ t("web.translate.save") }}
        </button>
      </template>
    </BottomSheet>
  </div>
</template>

<script setup lang="ts">
import { BookmarkPlus, Trash2 } from "lucide-vue-next";
import { onMounted } from "vue";
import { createWordOfDay } from "../client/word-of-day";
import { t } from "../vue/i18n";
import { showPlansFor } from "../vue/paid-features";
import { fieldsOf, useScreen } from "../vue/use-screen";
import BottomSheet from "./BottomSheet.vue";
import ExampleList from "./ExampleList.vue";
import LangBadge from "./LangBadge.vue";
import LangFlag from "./LangFlag.vue";
import SpeakButton from "./SpeakButton.vue";
import TranslationLines from "./word/TranslationLines.vue";
import WordHeadline from "./word/WordHeadline.vue";

const day = useScreen(createWordOfDay);
const { word, open, saved, pending, notice } = fieldsOf(day);
onMounted(day.load);
</script>
