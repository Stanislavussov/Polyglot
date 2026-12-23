<template>
  <li>
    <div :class="['flex items-end gap-2', word.mine && 'flex-row-reverse']">
      <MonsterFigure :monster="sender.monster" class="size-10 shrink-0 max-sm:hidden" />
      <div
        :class="[
          'relative min-w-40 max-w-[calc(100%-1.75rem)] sm:max-w-[min(26rem,calc(100%-4.75rem))] rounded-3xl px-4 py-3 text-base',
          word.mine ? 'rounded-br-md bg-surface' : 'rounded-bl-md bg-primary-soft',
        ]"
      >
        <span class="sr-only select-none">{{ sender.nickname }}</span>
        <!-- Built as a dictionary card: the word, then what it means in each of the reader's languages. -->
        <div class="flex items-center justify-between gap-4">
          <LangBadge :code="word.sourceLang" />
          <!-- On a phone a column for the monster pushed every message to the middle: there it takes the empty corner. -->
          <MonsterFigure :monster="sender.monster" class="size-9 shrink-0 sm:hidden" />
        </div>
        <WordHeadline :size="headlineSizeFor(word.original)" :text="word.original" :emoji="word.emoji" :lang="word.sourceLang" />
        <template v-if="word.meanings.length">
          <hr class="my-3 border-line" />
          <TranslationLines :lines="word.meanings" />
        </template>
        <!-- On the message's edge, half over it: inside, it read as one more line of the word. It stands beside the text
             and the buttons, so nothing moves when it comes. Only two people are here: the name is for screen readers. -->
        <span
          v-if="word.reaction"
          :class="['absolute bottom-2 grid size-10 place-items-center rounded-full bg-surface-muted ring-4 ring-canvas', word.mine ? '-left-7' : '-right-7']"
        >
          <span class="text-2xl leading-none">{{ word.reaction }}</span><span class="sr-only select-none">{{ reader.nickname }}</span>
        </span>
      </div>
    </div>
    <!-- Under the bubble, not under the monster beside it. -->
    <div v-if="!word.mine" class="mt-2 space-y-2 sm:pl-12">
      <div class="flex items-center gap-2">
        <ReactionPicker :reaction="word.reaction" @react="(reaction) => emit('react', reaction)" />
        <button type="button" class="btn-card" :aria-disabled="word.saved || saving" @click="!word.saved && !saving && emit('save')">
          <component :is="word.saved ? Check : BookmarkPlus" class="size-4" aria-hidden="true" />
          {{ t(word.saved ? "web.translate.saved" : "web.translate.save") }}
        </button>
      </div>
      <p v-if="word.savesAs && !word.saved" class="break-words text-sm text-ink-muted">{{ t("web.friends.savesAs", { word: word.savesAs }) }}</p>
    </div>
  </li>
</template>

<script setup lang="ts">
import { BookmarkPlus, Check } from "lucide-vue-next";
import { t } from "../lib/i18n";
import type { HistoryWord, LearnerProfile } from "../lib/types";
import { headlineSizeFor } from "../lib/word-card";
import LangBadge from "./LangBadge.vue";
import MonsterFigure from "./MonsterFigure.vue";
import ReactionPicker from "./ReactionPicker.vue";
import TranslationLines from "./word/TranslationLines.vue";
import WordHeadline from "./word/WordHeadline.vue";

/** `reader`: who got the word, the only one who can answer it. */
defineProps<{ word: HistoryWord; sender: LearnerProfile; reader: LearnerProfile; saving: boolean }>();
const emit = defineEmits<{ react: [reaction: string | null]; save: [] }>();
</script>
