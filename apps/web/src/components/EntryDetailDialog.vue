<template>
  <!-- Full height from the first frame: sized to the short placeholder, the sheet opened halfway and then
       jumped open the rest of the way when the word arrived. -->
  <BottomSheet :open="entryId !== null" panel-class="h-[85dvh] sm:h-[75dvh]" @close="emit('close')">
    <!-- Same order as the dictionary card: language and sound, then the word, a line, the translations. -->
    <template #header>
      <div class="flex min-w-0 items-center gap-2">
        <DialogTitle class="sr-only">{{ headword }}</DialogTitle>
        <LangBadge v-if="sourceLang" :code="sourceLang" />
        <SpeakButton
          v-if="entryId !== null && sourceLang && speakLangs.includes(sourceLang)"
          :entry-id="entryId"
          :lang="sourceLang"
          :text="headword"
          :access="audio"
          @locked="showPlansFor"
          @notice="card.showNotice"
        />
      </div>
    </template>
    <p v-if="notice" role="status" class="mb-4 rounded-2xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">{{ t(notice) }}</p>
    <EntryDetail :card="card" :audio="audio" :speak-langs="speakLangs" />
  </BottomSheet>
</template>

<script setup lang="ts">
import { DialogTitle } from "reka-ui";
import { computed, watch } from "vue";
import { createEntry, entryHeadword, entrySourceLang } from "../client/entry";
import type { AudioAccess, DictionaryItem } from "../lib/types";
import { t } from "../vue/i18n";
import { showPlansFor } from "../vue/paid-features";
import { fieldsOf, useScreen } from "../vue/use-screen";
import { useStore } from "../vue/use-store";
import BottomSheet from "./BottomSheet.vue";
import EntryDetail from "./EntryDetail.vue";
import LangBadge from "./LangBadge.vue";
import SpeakButton from "./SpeakButton.vue";

const props = defineProps<{ entryId: number | null; fallback: DictionaryItem | null; audio: AudioAccess }>();
const emit = defineEmits<{ close: [] }>();

const card = useScreen(createEntry);
const state = useStore(card);
const { notice } = fieldsOf(card);
const sourceLang = computed(() => entrySourceLang(state.value));
const headword = computed(() => entryHeadword(state.value));
const speakLangs = computed(() => state.value.known?.speakLangs ?? []);

watch(
  () => props.entryId,
  (id) => card.open(id, props.fallback),
);
</script>
