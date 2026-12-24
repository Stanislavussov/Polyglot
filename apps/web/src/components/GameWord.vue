<template>
  <PopoverRoot @update:open="onOpen">
    <PopoverTrigger v-if="$slots.default" as-child><slot /></PopoverTrigger>
    <PopoverTrigger
      v-else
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
              v-if="audio !== 'off' && state !== 'removed'"
              :entry-id="item.entryId ?? undefined"
              :starter-id="item.starterId"
              :day-word-id="item.dayWordId"
              :lang="lang"
              :text="item.answer"
              :access="audio"
              @notice="notice = $event"
            />
            <SaveToggle :state="state" :pending="pending" @save="emit('change', 'save')" @remove="emit('change', 'remove')" @restore="emit('change', 'restore')" />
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
import { ref } from "vue";
import { t } from "../lib/i18n";
import type { SaveState } from "../lib/save-button";
import { settings } from "../lib/settings-store";
import type { AudioAccess } from "../lib/types";
import { showGameTranslation } from "../lib/word-game-settings";
import LangBadge from "./LangBadge.vue";
import SpeakButton from "./SpeakButton.vue";
import SaveToggle from "./word/SaveToggle.vue";
import TranslationLines from "./word/TranslationLines.vue";
import WordHeadline from "./word/WordHeadline.vue";

type PlayedWord = Pick<SnakeItem, "entryId" | "starterId" | "answer" | "clue" | "clueLang"> & { dayWordId?: number };
// The default slot replaces the underlined word as what opens the card; `translationShown` skips the game's "show the translation".
const props = defineProps<{ item: PlayedWord; lang: string; audio: AudioAccess; state: SaveState; pending: boolean; failed: boolean; translationShown?: boolean }>();
const emit = defineEmits<{ open: [open: boolean]; change: [change: "save" | "remove" | "restore"] }>();

const translated = ref(props.translationShown || showGameTranslation.value);
const notice = ref<string | null>(null);

function onOpen(open: boolean): void {
  if (open) {
    translated.value = props.translationShown || showGameTranslation.value;
    notice.value = null;
  }
  emit("open", open);
}
</script>
