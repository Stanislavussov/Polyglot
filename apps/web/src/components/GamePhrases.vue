<template>
  <div v-if="missed.length > 0" class="space-y-2">
    <h3 class="text-xl font-semibold">{{ t(titles.missed) }}</h3>
    <GamePhraseList :phrases="missed" :saved="saved" :failed="failed" :audio="audio" :short="short" @listen="emit('listen', $event)" @save="phrases.save" />
  </div>
  <CardFold v-if="right.length > 0" :label="t(titles.right, { count: right.length })">
    <GamePhraseList :phrases="right" :saved="saved" :failed="failed" :audio="audio" :short="short" @listen="emit('listen', $event)" @save="phrases.save" />
  </CardFold>
</template>

<script setup lang="ts">
import type { FeatureState } from "@polyglot/core/paid-features";
import { onMounted } from "vue";
import { t } from "../vue/i18n";
import { createGamePhrases } from "../client/game-phrases";
import type { PhraseGame, PlayedPhrase } from "../lib/learn-types";
import { fieldsOf, useScreen } from "../vue/use-screen";
import CardFold from "./CardFold.vue";
import GamePhraseList from "./GamePhraseList.vue";

/** What was played in a game with phrases of its own: the missed ones in sight, the rest one tap away. */
const props = withDefaults(
  defineProps<{
    game: PhraseGame;
    missed: readonly PlayedPhrase[];
    right: readonly PlayedPhrase[];
    titles?: { missed: string; right: string };
    // See `GamePhraseList`.
    audio?: FeatureState;
    short?: boolean;
  }>(),
  { titles: () => ({ missed: "web.run.missed", right: "web.run.right" }) },
);
const emit = defineEmits<{ listen: [id: string] }>();

const phrases = useScreen(createGamePhrases, { game: props.game, phrases: [...props.missed, ...props.right] });
const { failed, saved } = fieldsOf(phrases);
onMounted(phrases.lookUp);
</script>
