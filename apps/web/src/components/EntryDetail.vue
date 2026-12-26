<template>
  <div v-if="failed" class="space-y-3">
    <p role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
    <button type="button" class="btn-secondary" @click="card.retry">{{ t("web.common.retry") }}</button>
  </div>

  <div v-else-if="!entry" class="space-y-4" aria-busy="true">
    <p class="sr-only" role="status">{{ t("web.common.loading") }}</p>
    <WordHeadline v-if="known" :size="headlineSizeFor(known.original)" :text="known.original" :emoji="known.emoji" />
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
    <SynonymList v-if="entry.sourceUsage" :synonyms="entry.sourceUsage.synonyms" />

    <!-- "Hard" words come back first: the same grade the bot's notification feedback sets. -->
    <div class="flex flex-wrap items-center gap-2">
      <button
        type="button"
        :class="['btn-card', important && '!bg-primary !text-primary-fg']"
        :aria-pressed="important"
        :disabled="saving"
        @click="card.toggleImportant"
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

    <div v-if="entry.sourceUsage" class="space-y-2 rounded-2xl bg-surface-muted px-4 py-3 text-base">
      <h3 class="section-label">{{ t("web.translate.aboutSource") }}</h3>
      <p v-if="entry.sourceUsage.headword" class="font-semibold">{{ entry.sourceUsage.headword }}</p>
      <p>{{ entry.sourceUsage.explanation }}</p>
      <ExampleList :examples="entry.sourceUsage.examples" />
    </div>

    <WordEtymology :explore="explore" />

    <EntryLangSection
      v-for="detail in split.others"
      :key="detail.lang"
      :detail="detail"
      :entry-id="entry.id"
      :audio="audio"
      :speaks="speakLangs.includes(detail.lang)"
      @notice="card.showNotice"
    />
    <WordExplorePanel :explore="explore" />
  </div>
</template>

<script setup lang="ts">
import { Star } from "lucide-vue-next";
import { computed } from "vue";
import type { EntryScreen } from "../client/entry";
import { splitNative } from "../lib/card-order";
import type { AudioAccess } from "../lib/types";
import { t } from "../vue/i18n";
import { settings } from "../vue/settings";
import { fieldsOf } from "../vue/use-screen";
import { headlineSizeFor } from "../vue/word-card";
import { useWordExplore } from "../vue/word-explore";
import EntryLangSection from "./EntryLangSection.vue";
import ExampleList from "./ExampleList.vue";
import SynonymList from "./word/SynonymList.vue";
import WordEtymology from "./WordEtymology.vue";
import WordExploreMenu from "./WordExploreMenu.vue";
import WordExplorePanel from "./WordExplorePanel.vue";
import WordHeadline from "./word/WordHeadline.vue";

const props = defineProps<{ card: EntryScreen; audio: AudioAccess; speakLangs: string[] }>();

// One card for the component's whole life.
const { entry, known, failed, important, saving } = fieldsOf(props.card);
const explore = useWordExplore(() => (entry.value ? { kind: "entry", entry: entry.value } : null));
const split = computed(() => splitNative(entry.value?.details ?? [], settings.value?.nativeLang));
</script>
