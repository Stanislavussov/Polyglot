<template>
  <!-- Synonyms or alternatives as one line of text, named on screen: bare words read as more translations. A dot parts
       them, because a phrase may hold commas of its own. -->
  <div v-if="words.length > 0" class="flex flex-wrap items-baseline gap-x-2 text-base" :class="{ 'gap-y-2': stream }">
    <p :id="labelId" class="py-0.5 text-ink-muted">{{ label }}:</p>
    <ul class="contents" role="list" :aria-labelledby="labelId">
      <li v-for="(word, index) in words" :key="word" class="min-w-0 py-0.5" :class="{ 'stream-in': stream }">
        <!-- On a streaming card it is a button from the start, pressable once the card is final: swapping text for a
             button moved the line. The dot sits inside, so it follows the last letter of a word that wraps. -->
        <component
          :is="stream || pickable ? 'button' : 'span'"
          v-bind="stream || pickable ? { type: 'button', disabled: !pickable, class: 'word-link', title: t('web.translate.searchSynonym', { text: word }), 'aria-label': t('web.translate.searchSynonym', { text: word }) } : {}"
          @click="pickable && emit('pick', word)"
          >{{ word }}<span v-if="index < words.length - 1" class="ml-2 inline-block text-ink-muted" aria-hidden="true">·</span></component
        >
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { useId } from "vue";
import { t } from "../../lib/i18n";

/** `pickable`: each word is a button that asks for its own card; `stream`: rows spaced for those taps from the start. */
defineProps<{ label: string; words: string[]; stream?: boolean; pickable?: boolean }>();
const emit = defineEmits<{ pick: [word: string] }>();
const labelId = useId();
</script>
