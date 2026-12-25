<template>
  <!-- A phrase found in a video or an article, not in the dictionary yet: the word card every other word has. -->
  <WordCard as="li">
    <div class="flex min-h-9 items-center justify-between gap-2">
      <LangBadge yielding :code="lang" />
      <div class="flex shrink-0 items-center gap-2">
        <SaveButton :saved="phrase.saved" @click="!phrase.saved && emit('save')" />
        <WordExploreMenu :explore="explore" />
      </div>
    </div>
    <WordHeadline as="h3" :size="headlineSizeFor(phrase.phrase)" :text="phrase.phrase" :emoji="phrase.emoji" />
    <template #body>
      <TranslationLines v-if="phrase.nativeTranslation" :lines="[{ lang: nativeLang, text: phrase.nativeTranslation }]" />
      <ExampleList :examples="examples" />
      <slot name="context" />
      <WordEtymology :explore="explore" />
      <WordExplorePanel :explore="explore" />
    </template>
  </WordCard>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { phraseCard } from "../lib/explore-cards";
import type { ExtractedPhrase } from "../lib/learn-api";
import { settings } from "../lib/settings-store";
import type { TranslateExample } from "../lib/types";
import { useWordExplore } from "../lib/use-word-explore";
import { headlineSizeFor } from "../lib/word-card";
import ExampleList from "./ExampleList.vue";
import LangBadge from "./LangBadge.vue";
import SaveButton from "./word/SaveButton.vue";
import TranslationLines from "./word/TranslationLines.vue";
import WordCard from "./word/WordCard.vue";
import WordHeadline from "./word/WordHeadline.vue";
import WordEtymology from "./WordEtymology.vue";
import WordExploreMenu from "./WordExploreMenu.vue";
import WordExplorePanel from "./WordExplorePanel.vue";

const props = defineProps<{ phrase: ExtractedPhrase; lang: string }>();
const emit = defineEmits<{ save: [] }>();

const nativeLang = computed(() => settings.value?.nativeLang ?? "");
const card = computed(() => phraseCard(props.phrase, props.lang, nativeLang.value));
// Keyed by the phrase: saving it changes the object, and that must not drop the conversation.
const explore = useWordExplore(() => ({ kind: "card", card: card.value, key: `phrase:${props.phrase.id}` }));

const examples = computed<TranslateExample[]>(() =>
  props.phrase.context ? [{ target: props.phrase.context, native: null, context: "" }] : [],
);
</script>
