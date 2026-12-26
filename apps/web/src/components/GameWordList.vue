<template>
  <ul class="divide-y divide-line">
    <li v-for="{ item, language, result } in list" :key="`${language}:${item.answer}`" class="flex items-start justify-between gap-3 py-3">
      <div class="min-w-0">
        <p class="text-base font-semibold"><GameWord :item="item" :lang="language" :audio="audio" :words="words" @open="emit('open', $event)" /></p>
        <p v-if="showGameTranslation" class="mt-1 break-words text-sm text-ink-muted">{{ item.clue }}</p>
        <p v-if="item.entryId === null" class="mt-1 text-sm text-primary">{{ t("web.games.newWord") }}</p>
        <p v-if="words.hasFailed({ ...item, lang: language })" role="alert" class="mt-1 text-sm text-danger">{{ t("web.common.error") }}</p>
      </div>
      <div class="flex shrink-0 flex-col items-end gap-2">
        <p class="flex items-center gap-1.5 pt-0.5 text-sm text-ink-muted">
          <component :is="RESULT[result].icon" class="size-4 shrink-0" aria-hidden="true" />{{ t(RESULT[result].label) }}
        </p>
        <GameSave :word="item.answer" :state="words.stateOf(item)" @save="words.keep({ ...item, lang: language })" />
      </div>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { Check, Lightbulb, SkipForward, X } from "lucide-vue-next";
import type { Component } from "vue";
import type { GameWords } from "../client/game-words";
import type { HistoryWord } from "../client/snake-store";
import type { AudioAccess } from "../lib/types";
import { t } from "../vue/i18n";
import { showGameTranslation } from "../vue/word-game-settings";
import GameSave from "./GameSave.vue";
import GameWord from "./GameWord.vue";

defineProps<{ list: readonly HistoryWord[]; audio: AudioAccess; words: GameWords }>();
const emit = defineEmits<{ open: [open: boolean] }>();

const RESULT: Record<HistoryWord["result"], { icon: Component; label: string }> = {
  solved: { icon: Check, label: "web.snake.result.solved" },
  helped: { icon: Lightbulb, label: "web.snake.result.helped" },
  missed: { icon: X, label: "web.explain.result.missed" },
  skipped: { icon: SkipForward, label: "web.snake.result.skipped" },
};
</script>
