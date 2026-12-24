<template>
  <ul class="divide-y divide-line">
    <li v-for="word in words" :key="`${word.language}:${word.item.answer}`" class="flex items-start justify-between gap-3 py-3">
      <div class="min-w-0">
        <p class="text-base font-semibold"><GameWord v-bind="propsOf(word)" @open="emit('open', $event)" @change="emit('change', word, $event)" /></p>
        <p v-if="showGameTranslation" class="mt-1 break-words text-sm text-ink-muted">{{ word.item.clue }}</p>
        <p v-if="word.item.entryId === null" class="mt-1 text-sm text-primary">{{ t("web.games.newWord") }}</p>
        <p v-if="propsOf(word).failed" role="alert" class="mt-1 text-sm text-danger">{{ t("web.common.error") }}</p>
      </div>
      <div class="flex shrink-0 flex-col items-end gap-2">
        <p class="flex items-center gap-1.5 pt-0.5 text-sm text-ink-muted">
          <component :is="RESULT[word.result].icon" class="size-4 shrink-0" aria-hidden="true" />{{ t(RESULT[word.result].label) }}
        </p>
        <GameSave :word="word.item.answer" :state="propsOf(word).state" @save="emit('change', word, propsOf(word).state === 'removed' ? 'restore' : 'save')" />
      </div>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { Check, Lightbulb, SkipForward, X } from "lucide-vue-next";
import type { Component } from "vue";
import { t } from "../lib/i18n";
import type { HistoryWord } from "../lib/snake-store";
import { showGameTranslation } from "../lib/word-game-settings";
import GameSave from "./GameSave.vue";
import GameWord from "./GameWord.vue";

defineProps<{ words: HistoryWord[]; propsOf: (word: HistoryWord) => InstanceType<typeof GameWord>["$props"] }>();
const emit = defineEmits<{ open: [open: boolean]; change: [word: HistoryWord, change: "save" | "remove" | "restore"] }>();

const RESULT: Record<HistoryWord["result"], { icon: Component; label: string }> = {
  solved: { icon: Check, label: "web.snake.result.solved" },
  helped: { icon: Lightbulb, label: "web.snake.result.helped" },
  missed: { icon: X, label: "web.explain.result.missed" },
  skipped: { icon: SkipForward, label: "web.snake.result.skipped" },
};
</script>
