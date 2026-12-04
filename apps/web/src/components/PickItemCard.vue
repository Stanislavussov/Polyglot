<template>
  <!-- Laid out as the translate card: language and sound on the left, the save toggle on the right. -->
  <article class="card space-y-3">
    <div class="flex min-h-9 items-center justify-between gap-2">
      <div class="flex min-w-0 flex-1 items-center gap-2.5 text-sm">
        <LangBadge :code="lang" />
        <SpeakButton v-if="audio !== 'off'" :pick-item-id="item.id" :lang="lang" :text="item.word" :access="audio" @notice="emit('notice', $event)" />
      </div>
      <SaveToggle :state="state" :pending="pending" @save="emit('save')" @remove="emit('remove')" @restore="emit('restore')" />
    </div>
    <WordHeadline as="h3" :text="item.word" :emoji="item.emoji" />
    <!-- The translation reads as on the translate card: a headline in the primary colour, right under the word. -->
    <WordHeadline tone="primary" :text="item.nativeTranslation" />
    <div v-if="item.note || examples.length > 0" class="space-y-2 rounded-xl bg-surface-muted px-4 py-3 text-sm">
      <p v-if="item.note">{{ item.note }}</p>
      <ExampleList :examples="examples" />
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { PickItem } from "../lib/learn-api";
import type { SaveState } from "../lib/save-button";
import type { AudioAccess, TranslateExample } from "../lib/types";
import ExampleList from "./ExampleList.vue";
import LangBadge from "./LangBadge.vue";
import SpeakButton from "./SpeakButton.vue";
import SaveToggle from "./word/SaveToggle.vue";
import WordHeadline from "./word/WordHeadline.vue";

const props = defineProps<{
  item: PickItem;
  lang: string;
  nativeLang: string;
  audio: AudioAccess;
  state: SaveState;
  pending?: boolean;
}>();
const emit = defineEmits<{ save: []; remove: []; restore: []; notice: [key: string] }>();

const examples = computed<TranslateExample[]>(() =>
  props.item.exampleTarget ? [{ target: props.item.exampleTarget, native: props.item.exampleNative, context: "" }] : [],
);
</script>
