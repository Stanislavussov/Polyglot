<template>
  <CardFold :label="t('web.games.history', { count: words.length })">
    <GameWordList :words="words" :props-of="propsOf" @open="emit('open', $event)" @change="(word, change) => emit('change', word, change)" />
  </CardFold>
</template>

<script setup lang="ts">
import { t } from "../lib/i18n";
import type { HistoryWord } from "../lib/snake-store";
import CardFold from "./CardFold.vue";
import type GameWord from "./GameWord.vue";
import GameWordList from "./GameWordList.vue";

defineProps<{ words: HistoryWord[]; propsOf: (word: HistoryWord) => InstanceType<typeof GameWord>["$props"] }>();
const emit = defineEmits<{ open: [open: boolean]; change: [word: HistoryWord, change: "save" | "remove" | "restore"] }>();
</script>
