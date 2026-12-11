<template>
  <div v-if="failed" class="space-y-3">
    <p role="alert" class="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
    <button type="button" class="btn-secondary" @click="emit('retry')">{{ t("web.common.retry") }}</button>
  </div>

  <div v-else-if="!entry" class="space-y-4" aria-busy="true">
    <p class="sr-only" role="status">{{ t("web.common.loading") }}</p>
    <WordHeadline v-if="fallback" :size="headlineSizeFor(fallback.original)" :text="fallback.original" :emoji="fallback.emoji" />
    <div v-else class="h-7 w-2/3 animate-pulse rounded bg-surface-muted" />
    <div class="space-y-3 border-t border-line pt-4">
      <div class="h-4 w-20 animate-pulse rounded bg-surface-muted" />
      <div class="h-6 w-1/2 animate-pulse rounded bg-surface-muted" />
      <div class="h-4 w-full animate-pulse rounded bg-surface-muted" />
      <div class="h-4 w-5/6 animate-pulse rounded bg-surface-muted" />
    </div>
  </div>

  <div v-else class="space-y-5">
    <WordHeadline
      as="h3"
      :size="headlineSizeFor(entry.sourceUsage?.headword ?? entry.original)"
      :text="entry.sourceUsage?.headword ?? entry.original"
      :emoji="entry.emoji"
    />
    <ul v-if="entry.sourceUsage && entry.sourceUsage.synonyms.length > 0" class="flex flex-wrap gap-2" :aria-label="t('web.translate.synonyms')">
      <li v-for="synonym in entry.sourceUsage.synonyms" :key="synonym" class="rounded-full bg-primary-soft px-3 py-1 text-base text-primary-soft-fg">{{ synonym }}</li>
    </ul>

    <!-- "Hard" words come back first: the same grade the bot's notification feedback sets. -->
    <div class="flex flex-wrap items-center gap-2">
      <button
        type="button"
        :class="['btn-secondary', important && '!border-primary !bg-primary-soft !text-primary-soft-fg']"
        :aria-pressed="important"
        :disabled="saving"
        @click="toggleImportant"
      >
        <Star class="size-4" :fill="important ? 'currentColor' : 'none'" aria-hidden="true" />
        {{ important ? t("web.dictionary.moreOftenOn") : t("web.dictionary.moreOften") }}
      </button>
      <WordExploreMenu :explore="explore" />
    </div>

    <EntryLangSection v-if="split.native" :detail="split.native" :entry-id="entry.id" />

    <div v-if="entry.nativeMeaning" class="space-y-2">
      <p v-if="entry.nativeMeaning" class="text-base">
        <span class="font-semibold text-ink-muted">{{ t("web.translate.nativeMeaning") }}:</span> {{ entry.nativeMeaning }}
      </p>
    </div>

    <div v-if="entry.sourceUsage" class="space-y-2 rounded-xl bg-surface-muted px-4 py-3 text-base">
      <h3 class="text-sm font-semibold uppercase tracking-wide text-ink-muted">{{ t("web.translate.aboutSource") }}</h3>
      <p v-if="entry.sourceUsage.headword" class="font-semibold">{{ entry.sourceUsage.headword }}</p>
      <p>{{ entry.sourceUsage.explanation }}</p>
      <ExampleList :examples="entry.sourceUsage.examples" />
    </div>

    <EntryLangSection
      v-for="detail in split.others"
      :key="detail.lang"
      :detail="detail"
      :entry-id="entry.id"
      :audio="audio"
      :speaks="speakLangs.includes(detail.lang)"
      @notice="(key) => emit('notice', key)"
    />
    <WordExplorePanel :explore="explore" />
  </div>
</template>

<script setup lang="ts">
import WordHeadline from "./word/WordHeadline.vue";
import { Star } from "lucide-vue-next";
import { computed, ref, watch } from "vue";
import { api } from "../lib/api";
import { splitNative } from "../lib/card-order";
import { t } from "../lib/i18n";
import { settings } from "../lib/settings-store";
import type { AudioAccess, DictionaryItem, EntryDetail } from "../lib/types";
import { useWordExplore } from "../lib/use-word-explore";
import { headlineSizeFor } from "../lib/word-card";
import EntryLangSection from "./EntryLangSection.vue";
import WordExploreMenu from "./WordExploreMenu.vue";
import WordExplorePanel from "./WordExplorePanel.vue";
import ExampleList from "./ExampleList.vue";

const props = defineProps<{
  entry: EntryDetail | null;
  fallback?: DictionaryItem | null;
  failed: boolean;
  audio: AudioAccess;
  speakLangs: string[];
}>();
const emit = defineEmits<{ retry: []; notice: [key: string] }>();

const explore = useWordExplore(() => (props.entry ? { kind: "entry", entry: props.entry } : null));

const split = computed(() => splitNative(props.entry?.details ?? [], settings.value?.nativeLang));

const important = ref(false);
const saving = ref(false);
watch(
  () => props.entry,
  (entry) => {
    important.value = entry?.difficulty === "hard";
  },
  { immediate: true },
);

async function toggleImportant(): Promise<void> {
  if (!props.entry || saving.value) return;
  const next = !important.value;
  important.value = next;
  saving.value = true;
  try {
    await api.setDifficulty(props.entry.id, next ? "hard" : "normal");
  } catch {
    important.value = !next;
  } finally {
    saving.value = false;
  }
}
</script>
