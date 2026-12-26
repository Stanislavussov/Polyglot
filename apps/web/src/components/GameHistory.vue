<template>
  <CardFold :label="t('web.games.history', { count: list.length })">
    <GameWordList :list="list" :audio="audio" :words="words" @open="emit('open', $event)" />
  </CardFold>
</template>

<script setup lang="ts">
import type { GameWords } from "../client/game-words";
import type { HistoryWord } from "../client/snake-store";
import type { AudioAccess } from "../lib/types";
import { t } from "../vue/i18n";
import CardFold from "./CardFold.vue";
import GameWordList from "./GameWordList.vue";

defineProps<{ list: readonly HistoryWord[]; audio: AudioAccess; words: GameWords }>();
const emit = defineEmits<{ open: [open: boolean] }>();
</script>
