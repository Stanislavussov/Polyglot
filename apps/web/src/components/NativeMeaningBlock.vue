<template>
  <!-- `stream` (the translate card): the meaning in full, never folded to one line; the note about the word and its
       examples open under "Show more", like each language's notes below. "Show more" holds its place while the card
       streams in: the note about the word arrives last, above the translations, and must not push them down. -->
  <div v-if="stream && (fold.lead || pending)">
    <!-- The placeholder folds shut as the meaning opens in its place: one line takes the same 44px, a longer one grows
         the card smoothly instead of pushing the translations down in one frame. -->
    <Transition name="collapse">
      <div v-if="fold.lead" class="collapse-box">
        <div><p class="flex min-h-11 items-center text-base">
          <span v-if="fold.lead === 'meaning'"
            ><span class="font-semibold text-ink-muted">{{ t("web.translate.nativeMeaning") }}:</span>{{ " " }}<StreamText :text="meaning ?? ''"
          /></span>
          <StreamText v-else :text="usage?.explanation ?? ''" />
        </p></div>
      </div>
      <div v-else class="collapse-box" aria-hidden="true">
        <div><div class="flex h-11 items-center"><div class="skeleton h-4 w-3/5 max-w-80 rounded-full" /></div></div>
      </div>
    </Transition>
    <ShowMore v-if="streamMore || pending" :disabled="!streamMore">
      <div v-if="streamMore" class="pt-1"><div class="space-y-2 rounded-2xl bg-surface-muted px-4 py-3 text-base">
        <h3 class="text-sm font-semibold uppercase tracking-wide text-ink-muted">{{ t("web.translate.aboutSource") }}</h3>
        <p v-if="fold.lead === 'meaning' && usage?.explanation">{{ usage.explanation }}</p>
        <ExampleList v-if="usage && usage.examples.length > 0" :examples="usage.examples" />
      </div></div>
    </ShowMore>
  </div>
  <div v-else-if="!stream && fold.lead" class="border-t border-line pt-4">
    <p v-if="fold.lead === 'meaning'" class="text-base">
      <span class="font-semibold text-ink-muted">{{ t("web.translate.nativeMeaning") }}:</span>
      {{ meaning }}
    </p>
    <div v-else-if="usage" class="space-y-2 rounded-2xl bg-surface-muted px-4 py-3 text-base">
      <h3 class="text-sm font-semibold uppercase tracking-wide text-ink-muted">{{ t("web.translate.aboutSource") }}</h3>
      <p>{{ usage.explanation }}</p>
    </div>
    <ShowMore v-if="fold.hasMore && usage" class="mt-3">
      <div class="pt-1">
        <div v-if="fold.lead === 'meaning'" class="space-y-2 rounded-2xl bg-surface-muted px-4 py-3 text-base">
          <h3 class="text-sm font-semibold uppercase tracking-wide text-ink-muted">{{ t("web.translate.aboutSource") }}</h3>
          <p>{{ usage.explanation }}</p>
          <ExampleList :examples="usage.examples" />
        </div>
        <ExampleList v-else :examples="usage.examples" />
      </div>
    </ShowMore>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { nativeFold } from "../lib/card-order";
import { t } from "../lib/i18n";
import type { EntryDetail } from "../lib/types";
import ExampleList from "./ExampleList.vue";
import ShowMore from "./ShowMore.vue";
import StreamText from "./StreamText.vue";

const props = defineProps<{
  meaning: string | null;
  usage: EntryDetail["sourceUsage"];
  stream?: boolean;
  /** More of the card is on its way: the block holds its place, and "Show more" waits. */
  pending?: boolean;
}>();

// A streamed card names the word's synonyms before its note: an empty note is not a note yet.
const fold = computed(() => nativeFold(props.meaning, props.stream && !props.usage?.explanation ? null : props.usage));
// What the folded part holds on the translate card: the note about the word under its meaning, and its examples.
const streamMore = computed(
  () => Boolean(fold.value.lead === "meaning" && props.usage?.explanation) || (props.usage?.examples.length ?? 0) > 0,
);
</script>
