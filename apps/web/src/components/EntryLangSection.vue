<template>
  <section class="border-t border-line pt-4">
    <LangBadge :code="detail.lang" />
    <WordHeadline class="mt-2" tone="primary" :text="detail.text">
      <template #after>
        <SpeakButton
          v-if="entryId !== undefined && audio && speaks"
          small
          :entry-id="entryId"
          :lang="detail.lang"
          :text="detail.text"
          :access="audio"
          @locked="showPlansFor"
          @notice="(key) => emit('notice', key)"
      /></template>
    </WordHeadline>
    <EquivalentNote class="mt-2" :type="detail.expressionType" :note="detail.equivalentNote" />
    <p v-if="detail.usageNote" class="mt-2 text-base">{{ detail.usageNote }}</p>
    <ConnotationNote class="mt-2" :note="detail.connotationWarning" />
    <SynonymList class="mt-3" :synonyms="detail.synonyms" />
    <div v-if="detail.alternatives.length > 0" class="mt-3">
      <h3 class="word-label">{{ t("web.translate.alternatives") }}</h3>
      <ul class="flex flex-wrap gap-2">
        <li v-for="alternative in detail.alternatives" :key="alternative" class="word-chip-quiet">{{ alternative }}</li>
      </ul>
    </div>
    <ExampleList class="mt-3" :examples="detail.examples" />

    <!-- Simplicity first: an action when there is something to do, one friendly line otherwise. -->
    <a v-if="entryId !== undefined && cta" :href="`/review/?entry=${entryId}`" class="btn-secondary mt-3 !text-primary">
      <RotateCw class="size-4" aria-hidden="true" />{{ t(cta) }}
    </a>
    <p v-else class="mt-3 flex items-center gap-2 text-sm text-ink-muted">
      <CalendarClock class="size-4 shrink-0" aria-hidden="true" />{{ schedule(detail.review) }}
    </p>
  </section>
</template>

<script setup lang="ts">
import LangBadge from "./LangBadge.vue";
import ConnotationNote from "./word/ConnotationNote.vue";
import EquivalentNote from "./word/EquivalentNote.vue";
import SynonymList from "./word/SynonymList.vue";
import WordHeadline from "./word/WordHeadline.vue";
import { CalendarClock, RotateCw } from "lucide-vue-next";
import { computed } from "vue";
import { formatDue } from "../lib/format";
import { lang, t } from "../lib/i18n";
import { languageName } from "../lib/settings-store";
import type { AudioAccess, EntryDetail, EntryReviewState } from "../lib/types";
import { showPlansFor } from "../lib/paid-features";
import SpeakButton from "./SpeakButton.vue";
import ExampleList from "./ExampleList.vue";

// Speaker props are optional: without them the section is read-only (no voice for this language).
const props = defineProps<{ detail: EntryDetail["details"][number]; entryId?: number; audio?: AudioAccess; speaks?: boolean }>();
const emit = defineEmits<{ notice: [key: string] }>();

// Only a word that is due is worth a tap; a new word just shows when it comes up (a "Start learning" button led nowhere new).
const cta = computed(() => {
  const review = props.detail.review;
  if (!review.dueAt || review.reviewCount === 0) return null;
  return formatDue(review.dueAt, lang.value).due ? "web.dictionary.reviewNow" : null;
});

function schedule(review: EntryReviewState): string {
  if (!review.dueAt) return t("web.dictionary.notScheduled");
  if (review.mature) return t("web.dictionary.reviewWellKnown");
  return t("web.dictionary.nextReview", { time: formatDue(review.dueAt, lang.value).time });
}
</script>
