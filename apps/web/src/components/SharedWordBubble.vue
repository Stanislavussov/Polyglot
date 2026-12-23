<template>
  <li>
    <div :class="['flex items-end gap-2', word.mine && 'flex-row-reverse']">
      <component
        :is="word.mine ? 'span' : 'button'"
        v-bind="word.mine ? {} : meet"
        :class="['shrink-0 rounded-full max-sm:hidden', !startsRun && 'invisible']"
        @click="!word.mine && emit('meet')"
      >
        <MonsterFigure :monster="sender.monster" class="size-10" />
      </component>
      <div
        :class="[
          'relative min-w-40 max-w-[calc(100%-1.75rem)] sm:max-w-[min(26rem,calc(100%-4.75rem))] rounded-3xl px-4 pb-3 pt-4 text-base',
          word.mine ? 'rounded-br-md bg-surface' : 'rounded-bl-md bg-primary-soft',
        ]"
      >
        <span class="sr-only select-none">{{ sender.nickname }}</span>
        <!-- On a phone a column for the monster pushed every message to the middle: there it sits half over the corner. -->
        <component
          :is="word.mine ? 'span' : 'button'"
          v-if="startsRun"
          v-bind="word.mine ? {} : meet"
          :class="['absolute -top-3 grid size-8 place-items-center rounded-full bg-surface-muted ring-2 ring-canvas sm:hidden', word.mine ? '-right-3' : '-left-3 before:absolute before:-inset-1.5']"
          @click="!word.mine && emit('meet')"
        >
          <MonsterFigure :monster="sender.monster" class="size-6" />
        </component>
        <!-- The word, then what it means in each of the reader's languages. -->
        <p class="text-sm text-ink-muted">{{ languageName(word.sourceLang) }}</p>
        <WordHeadline :size="headlineSizeFor(word.original)" :text="word.original" :emoji="word.emoji" :lang="word.sourceLang" />
        <template v-if="word.meanings.length">
          <hr class="my-3 border-line" />
          <!-- Smaller flags than on a dictionary card: beside the emoji and the reaction, full ones were too much. -->
          <ul class="space-y-1">
            <li v-for="meaning in word.meanings" :key="meaning.lang" class="flex gap-2">
              <LangFlag class="mt-[calc((1lh_-_1rem)/2)] !size-4" :code="meaning.lang" />
              <span class="sr-only">{{ languageName(meaning.lang) }}</span>
              <span class="min-w-0 break-words" :lang="meaning.lang">{{ meaning.text }}</span>
            </li>
          </ul>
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
import { computed } from "vue";
import { t } from "../lib/i18n";
import { languageName } from "../lib/settings-store";
import type { HistoryWord, LearnerProfile } from "../lib/types";
import { headlineSizeFor } from "../lib/word-card";
import LangFlag from "./LangFlag.vue";
import MonsterFigure from "./MonsterFigure.vue";
import ReactionPicker from "./ReactionPicker.vue";
import WordHeadline from "./word/WordHeadline.vue";

/** `reader`: who got the word, the only one who can answer it. `startsRun`: the first of several from one sender shows the monster. */
const props = defineProps<{ word: HistoryWord; sender: LearnerProfile; reader: LearnerProfile; startsRun: boolean; saving: boolean }>();
const emit = defineEmits<{ react: [reaction: string | null]; save: []; meet: [] }>();

/** The friend's monster opens the friend; the learner's own one is only a picture. */
const meet = computed(() => ({ type: "button", "aria-label": props.sender.nickname, "aria-haspopup": "dialog" }));
</script>
