<template>
  <!-- `stream` (the translate card): the meaning in full, never folded to one line; the note about the word and its
       examples wait under "Show more", like each language's notes below. The toggle holds its place while the card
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
    <Transition name="collapse">
      <div v-if="expanded && streamMore" :id="moreId" class="collapse-box">
        <div><div class="pt-1"><div class="space-y-2 rounded-xl bg-surface-muted px-4 py-3 text-base">
          <h3 class="text-sm font-semibold uppercase tracking-wide text-ink-muted">{{ t("web.translate.aboutSource") }}</h3>
          <p v-if="fold.lead === 'meaning' && usage?.explanation">{{ usage.explanation }}</p>
          <ExampleList v-if="usage && usage.examples.length > 0" :examples="usage.examples" />
        </div></div></div>
      </div>
    </Transition>
    <ShowMoreToggle v-if="streamMore || pending" class="!mt-0" v-model="expanded" :controls="moreId" :disabled="!streamMore" />
  </div>
  <div v-else-if="!stream && fold.lead" class="border-t border-line pt-4">
    <p v-if="fold.lead === 'meaning'" class="text-base">
      <span class="font-semibold text-ink-muted">{{ t("web.translate.nativeMeaning") }}:</span>
      {{ meaning }}
    </p>
    <Transition name="collapse">
      <div v-if="usage && (fold.lead === 'usage' || expanded)" :id="fold.lead === 'meaning' ? moreId : undefined" class="collapse-box">
        <div><div :class="{ 'pt-3': fold.lead === 'meaning' }"><div class="rounded-xl bg-surface-muted px-4 py-3 text-base">
          <h3 class="text-sm font-semibold uppercase tracking-wide text-ink-muted">{{ t("web.translate.aboutSource") }}</h3>
          <p class="mt-2">{{ usage.explanation }}</p>
          <Transition name="collapse">
            <div v-if="expanded" :id="fold.lead === 'usage' ? moreId : undefined" class="collapse-box">
              <div><ExampleList class="pt-2" :examples="usage.examples" /></div>
            </div>
          </Transition>
        </div></div></div>
      </div>
    </Transition>
    <ShowMoreToggle v-if="fold.hasMore" v-model="expanded" :controls="moreId" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { nativeFold } from "../lib/card-order";
import { t } from "../lib/i18n";
import type { EntryDetail } from "../lib/types";
import ExampleList from "./ExampleList.vue";
import ShowMoreToggle from "./ShowMoreToggle.vue";
import StreamText from "./StreamText.vue";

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
</script>
