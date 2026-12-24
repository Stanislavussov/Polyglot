<template>
  <div v-if="missed.length > 0" class="space-y-2">
    <h3 class="text-xl font-semibold">{{ t("web.run.missed") }}</h3>
    <GamePhraseList :phrases="missed" :saved="saved" :failed="failed" @listen="emit('listen', $event)" @save="save" />
  </div>
  <CardFold v-if="right.length > 0" :label="t('web.run.right', { count: right.length })">
    <GamePhraseList :phrases="right" :saved="saved" :failed="failed" @listen="emit('listen', $event)" @save="save" />
  </CardFold>
</template>

<script setup lang="ts">
import { onMounted } from "vue";
import { t } from "../lib/i18n";
import type { PhraseGame } from "../lib/learn-api";
import { type PlayedPhrase, useGamePhrases } from "../lib/use-game-phrases";
import CardFold from "./CardFold.vue";
import GamePhraseList from "./GamePhraseList.vue";

/** What was played in a game with phrases of its own: the missed ones in sight, the rest one tap away. */
const props = defineProps<{ game: PhraseGame; missed: readonly PlayedPhrase[]; right: readonly PlayedPhrase[] }>();
const emit = defineEmits<{ listen: [id: string] }>();

const { failed, lookUp, save, saved } = useGamePhrases(props.game);
onMounted(() => lookUp([...props.missed, ...props.right].map(({ id }) => id)));
</script>
