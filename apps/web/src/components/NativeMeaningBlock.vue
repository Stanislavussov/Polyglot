<template>
  <!-- `stream` (the translate card): one line under the word that opens the rest itself — a separate "Show more" row
       up there read as one control too many. Its 44px place is held while the card streams in: the note about the word
       arrives last, above the translations, and must not push them down. -->
  <div v-if="stream && (fold.lead || pending)">
    <button
      v-if="fold.lead && (streamMore || clamped)"
      type="button"
      class="flex min-h-11 w-full items-center gap-2 rounded-xl text-left text-base [@media(hover:hover)]:hover:text-primary"
      :aria-expanded="expanded"
      :aria-controls="moreId"
      @click="expanded = !expanded"
    >
      <span :class="['min-w-0 flex-1', { 'line-clamp-1': !expanded }]">
        <template v-if="fold.lead === 'meaning'"
          ><span class="font-semibold text-ink-muted">{{ t("web.translate.nativeMeaning") }}:</span>{{ " " }}<StreamText :text="meaning ?? ''"
        /></template>
        <StreamText v-else :text="usage?.explanation ?? ''" />
      </span>
      <ChevronDown :class="['size-4 shrink-0 text-primary transition-transform', { 'rotate-180': expanded }]" aria-hidden="true" />
    </button>
    <p v-else-if="fold.lead" class="flex min-h-11 items-center text-base">
      <span v-if="fold.lead === 'meaning'"
        ><span class="font-semibold text-ink-muted">{{ t("web.translate.nativeMeaning") }}:</span>{{ " " }}<StreamText :text="meaning ?? ''"
      /></span>
      <StreamText v-else :text="usage?.explanation ?? ''" />
    </p>
    <div v-else class="flex h-11 items-center" aria-hidden="true"><div class="skeleton h-4 w-3/5 max-w-80 rounded-full" /></div>
    <div v-if="expanded && streamMore" :id="moreId" class="mt-1 space-y-2 rounded-xl bg-surface-muted px-4 py-3 text-base">
      <h3 class="text-sm font-semibold uppercase tracking-wide text-ink-muted">{{ t("web.translate.aboutSource") }}</h3>
      <p v-if="fold.lead === 'meaning' && usage?.explanation">{{ usage.explanation }}</p>
      <ExampleList v-if="usage && usage.examples.length > 0" :examples="usage.examples" />
    </div>
  </div>
  <div v-else-if="!stream && fold.lead" class="border-t border-line pt-4">
    <p v-if="fold.lead === 'meaning'" class="text-base">
      <span class="font-semibold text-ink-muted">{{ t("web.translate.nativeMeaning") }}:</span>
      {{ meaning }}
    </p>
    <div v-if="usage && (fold.lead === 'usage' || expanded)" :id="fold.lead === 'meaning' ? moreId : undefined" :class="['space-y-2 rounded-xl bg-surface-muted px-4 py-3 text-base', { 'mt-3': fold.lead === 'meaning' }]">
      <h3 class="text-sm font-semibold uppercase tracking-wide text-ink-muted">{{ t("web.translate.aboutSource") }}</h3>
      <p>{{ usage.explanation }}</p>
      <ExampleList v-if="expanded" :id="fold.lead === 'usage' ? moreId : undefined" :examples="usage.examples" />
    </div>
    <ShowMoreToggle v-if="fold.hasMore" v-model="expanded" :controls="moreId" />
  </div>
</template>

<script setup lang="ts">
import { ChevronDown } from "lucide-vue-next";
import { computed, ref } from "vue";
import { nativeFold } from "../lib/card-order";
import { t } from "../lib/i18n";
import type { EntryDetail } from "../lib/types";
import ExampleList from "./ExampleList.vue";
import ShowMoreToggle from "./ShowMoreToggle.vue";
import StreamText from "./StreamText.vue";

// A line this long may not fit one line on a phone: "Show more" then opens the rest of it.
const ONE_LINE = 40;

const props = defineProps<{
  meaning: string | null;
  usage: EntryDetail["sourceUsage"];
  idPrefix: string;
  stream?: boolean;
  /** More of the card is on its way: the block holds its place, and "Show more" waits. */
  pending?: boolean;
}>();

const expanded = ref(false);
const moreId = computed(() => `${props.idPrefix}-native-more`);
// A streamed card names the word's synonyms before its note: an empty note is not a note yet.
const fold = computed(() => nativeFold(props.meaning, props.stream && !props.usage?.explanation ? null : props.usage));
// What the folded part holds on the translate card: the note about the word under its meaning, and its examples.
const streamMore = computed(
  () => Boolean(fold.value.lead === "meaning" && props.usage?.explanation) || (props.usage?.examples.length ?? 0) > 0,
);
const clamped = computed(() => {
  const lead = fold.value.lead === "meaning" ? props.meaning : props.usage?.explanation;
  return (lead?.length ?? 0) > ONE_LINE;
});
</script>
