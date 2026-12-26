<template>
  <PopoverRoot @update:open="onOpen">
    <PopoverTrigger
      :lang="lang"
      class="relative max-w-full break-words rounded-lg underline decoration-dotted decoration-2 underline-offset-4 after:absolute after:-inset-2 after:content-['']"
      :aria-label="t('web.games.openWord', { word: item.answer })"
    >{{ item.answer }}</PopoverTrigger>
    <PopoverPortal>
      <PopoverContent :side-offset="10" :collision-padding="16" :aria-label="item.answer" class="menu z-30 w-80 max-w-[calc(100vw-2rem)] space-y-3 p-4 text-left">
        <div class="flex items-center justify-between gap-3">
          <LangBadge :code="lang" yielding />
          <div class="flex shrink-0 items-center gap-2">
            <SpeakButton
              v-if="state !== 'removed'"
              :entry-id="item.entryId ?? undefined"
              :starter-id="item.starterId"
              :lang="lang"
              :text="item.answer"
              :access="audio"
              @locked="showPlansFor"
              @notice="notice = $event"
            />
            <SaveToggle :state="state" :pending="words.get().saving" @save="change('save')" @remove="change('remove')" @restore="change('restore')" />
          </div>
        </div>
        <WordHeadline :text="item.answer" :lang="lang" />
        <TranslationLines v-if="translated" :lines="[{ lang: item.clueLang ?? settings?.nativeLang ?? '', text: item.clue }]" />
        <button v-else type="button" class="btn-secondary" @click="translated = true"><Eye class="size-4" aria-hidden="true" />{{ t("web.games.reveal") }}</button>
        <p role="status" :class="['text-sm', { 'sr-only': !failed && !notice }]">{{ failed ? t("web.common.error") : notice ? t(notice) : "" }}</p>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>

<script setup lang="ts">
import type { SnakeItem } from "@polyglot/core/word-snake";
import { Eye } from "lucide-vue-next";
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from "reka-ui";
import { computed, ref } from "vue";
import type { GameWords, WordChange } from "../client/game-words";
import { t } from "../vue/i18n";
import { settings } from "../vue/settings";
import type { AudioAccess } from "../lib/types";
import { showGameTranslation } from "../vue/word-game-settings";
import LangBadge from "./LangBadge.vue";
import { showPlansFor } from "../vue/paid-features";
import SpeakButton from "./SpeakButton.vue";
import SaveToggle from "./word/SaveToggle.vue";
import TranslationLines from "./word/TranslationLines.vue";
import WordHeadline from "./word/WordHeadline.vue";

type PlayedWord = Pick<SnakeItem, "entryId" | "starterId" | "answer" | "clue" | "clueLang">;
const props = defineProps<{ item: PlayedWord; lang: string; audio: AudioAccess; words: GameWords }>();
const emit = defineEmits<{ open: [open: boolean] }>();

const named = computed(() => ({ ...props.item, lang: props.lang }));
const state = computed(() => props.words.stateOf(props.item));
const failed = computed(() => props.words.hasFailed(named.value));
const change = (how: WordChange) => props.words.change(named.value, how);
const translated = ref(showGameTranslation.value);
const notice = ref<string | null>(null);

function onOpen(open: boolean): void {
  if (open) {
    translated.value = showGameTranslation.value;
    notice.value = null;
  }
  props.words.forgetFailure();
  emit("open", open);
}
</script>
