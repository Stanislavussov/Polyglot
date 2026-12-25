<template>
  <ul class="divide-y divide-line">
    <li v-for="phrase in phrases" :key="phrase.id" class="flex flex-wrap items-center justify-end gap-x-3 gap-y-2 py-3">
      <div class="min-w-0 flex-1 basis-full sm:basis-0">
        <p lang="en" class="break-words text-base font-semibold">{{ phrase.text }}</p>
        <p v-if="phrase.meaning" :lang="phrase.meaning.lang" class="break-words text-sm text-ink-muted">{{ phrase.meaning.text }}</p>
        <p v-if="phrase.example" lang="en" class="break-words text-sm">{{ phrase.example }}</p>
      </div>
      <slot name="listen" :phrase="phrase">
        <button type="button" class="btn-icon shrink-0" :aria-label="t('web.audio.listenLabel', { text: phrase.example ?? phrase.text })" :title="t('web.audio.listen')" @click="emit('listen', phrase.id)"><Volume2 class="size-4" aria-hidden="true" /></button>
      </slot>
      <GameSave v-if="phrase.savable" :word="phrase.text" :state="saved.has(phrase.id) ? 'saved' : 'unsaved'" @save="emit('save', phrase.id)" />
      <p v-if="failed === phrase.id" role="alert" class="basis-full text-sm text-danger">{{ t("web.common.error") }}</p>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { Volume2 } from "lucide-vue-next";
import { t } from "../lib/i18n";
import type { PlayedPhrase } from "../lib/use-game-phrases";
import GameSave from "./GameSave.vue";

defineProps<{ phrases: readonly PlayedPhrase[]; saved: ReadonlySet<string>; failed: string | null }>();
/** `listen`: another way to say a phrase that has no recording. */
defineSlots<{ listen?: (props: { phrase: PlayedPhrase }) => unknown }>();
const emit = defineEmits<{ listen: [id: string]; save: [id: string] }>();
</script>
