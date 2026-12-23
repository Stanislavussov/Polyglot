<template>
  <ul class="divide-y divide-line">
    <li v-for="{ item, result } in words" :key="`${item.lang}-${item.starterId ?? item.entryId}`" class="flex items-start justify-between gap-3 py-3">
      <div class="min-w-0">
        <p class="flex items-start gap-2 text-base font-semibold">
          <LangFlag class="mt-0.5 shrink-0" :code="item.lang" /><span class="sr-only">{{ languageName(item.lang) }}</span>
          <GameWord :item="item" :lang="item.lang" :audio="audio" :state="stateOf(item)" :pending="pending" :failed="failed" @open="emit('open')" @change="emit('change', item, $event)" />
        </p>
        <p v-if="showGameTranslation" class="mt-1 break-words text-sm text-ink-muted">{{ item.clue }}</p>
        <p v-if="stateOf(item) === 'unsaved'" class="mt-1 text-sm text-primary">{{ t("web.games.newWord") }}</p>
      </div>
      <p v-if="result" class="flex shrink-0 items-center gap-1.5 pt-0.5 text-sm text-ink-muted">
        <component :is="result === 'fed' ? Check : X" class="size-4 shrink-0" aria-hidden="true" />{{ t(`web.feed.result.${result}`) }}
      </p>
    </li>
  </ul>
</template>

<script setup lang="ts">
import type { FeedItem, FeedResult } from "@polyglot/core/word-feed";
import { Check, X } from "lucide-vue-next";
import { t } from "../lib/i18n";
import type { SaveState } from "../lib/save-button";
import { languageName } from "../lib/settings-store";
import type { AudioAccess } from "../lib/types";
import { showGameTranslation } from "../lib/word-game-settings";
import GameWord from "./GameWord.vue";
import LangFlag from "./LangFlag.vue";

defineProps<{
  words: { item: FeedItem; result?: FeedResult }[];
  audio: AudioAccess;
  stateOf: (item: FeedItem) => SaveState;
  pending: boolean;
  failed: boolean;
}>();
const emit = defineEmits<{ open: []; change: [item: FeedItem, change: "save" | "remove" | "restore"] }>();
</script>
