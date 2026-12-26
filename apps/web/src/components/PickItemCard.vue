<template>
  <!-- Laid out as the translate card: language and sound on the left, the save toggle on the right. -->
  <article class="card space-y-3">
    <div class="flex min-h-9 items-center justify-between gap-2">
      <div class="flex min-w-0 flex-1 items-center gap-2.5 text-sm">
        <LangBadge yielding :code="lang" />
        <SpeakButton :pick-item-id="item.id" :lang="lang" :text="item.word" :access="audio" @locked="showPlansFor" @notice="emit('notice', $event)" />
      </div>
      <div class="flex shrink-0 items-center gap-2">
        <SaveToggle :state="state" :pending="pending" @save="emit('save')" @remove="emit('remove')" @restore="emit('restore')" />
        <WordExploreMenu :explore="explore" />
      </div>
    </div>
    <WordHeadline as="h3" :text="item.word" :emoji="item.emoji" />
    <TranslationLines :lines="[{ lang: nativeLang, text: item.nativeTranslation }]" size="xl" />
    <div v-if="item.note || examples.length > 0" class="space-y-2 rounded-2xl bg-surface-muted px-4 py-3 text-sm">
      <p v-if="item.note">{{ item.note }}</p>
      <ExampleList :examples="examples" />
    </div>
    <WordEtymology :explore="explore" />
    <WordExplorePanel :explore="explore" />
  </article>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { pickItemCard } from "../lib/explore-cards";
import type { PickItem } from "../lib/learn-types";
import type { SaveState } from "../lib/save-button";
import type { AudioAccess, TranslateExample } from "../lib/types";
import { useWordExplore } from "../lib/use-word-explore";
import ExampleList from "./ExampleList.vue";
import LangBadge from "./LangBadge.vue";
import { showPlansFor } from "../vue/paid-features";
import SpeakButton from "./SpeakButton.vue";
import SaveToggle from "./word/SaveToggle.vue";
import TranslationLines from "./word/TranslationLines.vue";
import WordHeadline from "./word/WordHeadline.vue";
import WordExploreMenu from "./WordExploreMenu.vue";
import WordEtymology from "./WordEtymology.vue";
import WordExplorePanel from "./WordExplorePanel.vue";

const props = defineProps<{
  item: PickItem;
  lang: string;
  nativeLang: string;
  audio: AudioAccess;
  state: SaveState;
  pending?: boolean;
}>();
const emit = defineEmits<{ save: []; remove: []; restore: []; notice: [key: string] }>();

// Keyed by the word: saving it changes the item, and that must not drop the conversation.
const explore = useWordExplore(() => ({ kind: "card", card: pickItemCard(props.item, props.lang, props.nativeLang), key: `pick:${props.item.id}` }));

const examples = computed<TranslateExample[]>(() =>
  props.item.exampleTarget ? [{ target: props.item.exampleTarget, native: props.item.exampleNative, context: "" }] : [],
);
</script>
