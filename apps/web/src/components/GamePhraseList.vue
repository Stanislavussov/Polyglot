<template>
  <ul class="divide-y divide-line">
    <li v-for="phrase in phrases" :key="phrase.id" class="flex flex-wrap items-center justify-end gap-x-3 gap-y-2 py-3">
      <div :class="['min-w-0 flex-1 sm:basis-0', short ? 'basis-28' : 'basis-full']">
        <p :lang="phrase.lang ?? 'en'" class="break-words text-base font-semibold">{{ phrase.text }}</p>
        <p v-if="phrase.meaning" :lang="phrase.meaning.lang" class="break-words text-sm text-ink-muted">{{ phrase.meaning.text }}</p>
        <p v-if="phrase.example" lang="en" class="break-words text-sm">{{ phrase.example }}</p>
      </div>
      <SpeakButton v-if="audio && phrase.lang" :lock-text-id="phrase.id" :lang="phrase.lang" :text="phrase.text" :access="audio" @locked="showPlansFor" @notice="notice = { id: phrase.id, key: $event }" />
      <button v-else type="button" class="btn-icon shrink-0" :aria-label="t('web.audio.listenLabel', { text: phrase.example ?? phrase.text })" :title="t('web.audio.listen')" @click="emit('listen', phrase.id)"><Volume2 class="size-4" aria-hidden="true" /></button>
      <GameSave v-if="phrase.savable" :word="phrase.text" :state="saved.has(phrase.id) ? 'saved' : 'unsaved'" @save="emit('save', phrase.id)" />
      <p v-if="notice?.id === phrase.id" role="status" class="basis-full text-sm text-ink-muted">{{ t(notice.key) }}</p>
      <p v-if="failed === phrase.id" role="alert" class="basis-full text-sm text-danger">{{ t("web.common.error") }}</p>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { Volume2 } from "lucide-vue-next";
import type { FeatureState } from "@polyglot/core/paid-features";
import { shallowRef } from "vue";
import { t } from "../vue/i18n";
import { showPlansFor } from "../vue/paid-features";
import type { PlayedPhrase } from "../lib/use-game-phrases";
import GameSave from "./GameSave.vue";
import SpeakButton from "./SpeakButton.vue";

defineProps<{ phrases: readonly PlayedPhrase[]; saved: ReadonlySet<string>; failed: string | null; /** Without recordings of its own a game is spoken by the server, a paid feature: its state here. */ audio?: FeatureState; /** Single words: on a phone their buttons stand beside them. */ short?: boolean }>();
const emit = defineEmits<{ listen: [id: string]; save: [id: string] }>();
const notice = shallowRef<{ id: string; key: string } | null>(null);
</script>
