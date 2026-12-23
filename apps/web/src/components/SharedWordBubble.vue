<template>
  <li>
    <div :class="['flex items-end gap-2', word.mine && 'flex-row-reverse']">
      <MonsterFigure :monster="sender.monster" class="size-10 shrink-0" />
      <div
        :class="[
          'min-w-40 max-w-[min(26rem,calc(100%-3rem))] rounded-3xl px-4 py-3 text-base',
          word.mine ? 'rounded-br-md bg-surface' : 'rounded-bl-md bg-primary-soft text-primary-soft-fg',
        ]"
      >
        <span class="sr-only select-none">{{ sender.nickname }}</span>
        <span class="block text-sm">{{ languageName(word.sourceLang) }}</span>
        <span class="block break-words text-2xl font-bold" :lang="word.sourceLang">{{ word.original }}</span>
        <span v-if="native" class="block break-words text-xl" :lang="native.lang">{{ native.text }}</span>
        <!-- The same word in the languages the reader learns: friends may learn different ones. -->
        <span v-for="other in learned" :key="other.lang" class="mt-2 block border-t border-line pt-2">
          <span class="block text-sm">{{ languageName(other.lang) }}</span>
          <span class="block break-words text-xl font-semibold" :lang="other.lang">{{ other.text }}</span>
        </span>
        <!-- On the word itself, as in Telegram. Only two people are here, so the name is left to screen readers. -->
        <span
          v-if="word.reaction"
          :class="['mt-2 inline-flex items-center rounded-full px-3 py-1', word.mine ? 'bg-surface-muted' : 'bg-surface text-ink']"
        >
          <span class="text-xl leading-none">{{ word.reaction }}</span><span class="sr-only select-none">{{ reader.nickname }}</span>
        </span>
      </div>
    </div>
    <!-- Under the bubble, not under the monster: it stands at the word it brought. -->
    <div v-if="!word.mine" class="mt-2 space-y-2 pl-12">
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
import { splitNative } from "../lib/card-order";
import { t } from "../lib/i18n";
import { languageName, settings } from "../lib/settings-store";
import type { HistoryWord, LearnerProfile } from "../lib/types";
import MonsterFigure from "./MonsterFigure.vue";
import ReactionPicker from "./ReactionPicker.vue";

/** `reader`: who got the word, the only one who can answer it. */
const props = defineProps<{ word: HistoryWord; sender: LearnerProfile; reader: LearnerProfile; saving: boolean }>();
const emit = defineEmits<{ react: [reaction: string | null]; save: [] }>();

const split = computed(() => splitNative(props.word.meanings, settings.value?.nativeLang));
const native = computed(() => split.value.native);
const learned = computed(() => split.value.others);
</script>
