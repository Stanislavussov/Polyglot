<template>
  <!-- `part` splits one translation in two for the translate card: the word and its synonyms in the group at the top,
       the notes and examples further down. Without it the block is whole, as in review. -->
  <div v-if="part !== 'details' || hasDetails" :class="[{ 'stream-in': stream }, part === 'head' ? '' : 'border-t border-line pt-4']">
    <!-- The copy button sits top right, like Save on the card, beside the language; the word spans the full width under it. -->
    <div v-if="part !== 'details'" class="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3">
      <LangBadge class="self-center" :code="translation.lang" />
      <button type="button" class="btn-icon col-start-2 row-start-1 self-center" :title="copied ? t('web.translate.copied') : t('web.translate.copy')" :aria-label="t('web.translate.copyLabel', { text: translation.text })" @click="copy">
        <Check v-if="copied" class="size-4" aria-hidden="true" />
        <Copy v-else class="size-4" aria-hidden="true" />
      </button>
      <div class="col-span-2 mt-1">
        <p v-if="translation.expressionType" class="word-tag">{{ translation.expressionType }}</p>
        <WordHeadline tone="primary" :text="translation.text" :stream="stream">
          <!-- A translation's sound sits right after it: the language row above belongs to the headword. -->
          <template v-if="$slots.speak" #after><slot name="speak" /></template>
        </WordHeadline>
      </div>
    </div>
    <LangBadge v-else :code="translation.lang" />

    <template v-if="part !== 'head'">
      <p v-if="translation.equivalentNote" class="mt-2 text-base text-ink-muted"><StreamText v-if="stream" :text="translation.equivalentNote" /><template v-else>{{ translation.equivalentNote }}</template></p>
      <p v-if="translation.connotationWarning" class="mt-2 flex items-start gap-2 rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">
        <TriangleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <StreamText v-if="stream" :text="translation.connotationWarning" /><template v-else>{{ translation.connotationWarning }}</template>
      </p>
    </template>
    <SynonymList v-if="part !== 'details'" class="mt-3" :synonyms="translation.synonyms" :stream="stream" />
    <template v-if="part !== 'head'">
      <ExampleList class="mt-3" :examples="translation.examples.slice(0, 1)" :stream="stream" />

      <template v-if="hasMore">
        <div v-if="expanded" :id="moreId" class="mt-3 space-y-3">
          <p v-if="translation.usageNote" class="text-base">{{ translation.usageNote }}</p>
          <div v-if="translation.alternatives.length > 0">
            <h3 class="word-label">{{ t("web.translate.alternatives") }}</h3>
            <ul class="flex flex-wrap gap-2">
              <li v-for="alternative in translation.alternatives" :key="alternative" class="word-chip-quiet">
                {{ alternative }}
              </li>
            </ul>
          </div>
          <ExampleList v-if="translation.examples.length > 1" :examples="translation.examples.slice(1)" />
        </div>
        <button
          type="button"
          class="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary hover:text-primary-hover"
          :aria-expanded="expanded"
          :aria-controls="moreId"
          @click="expanded = !expanded"
        >
          <ChevronDown class="size-4 transition-transform" :class="{ 'rotate-180': expanded }" aria-hidden="true" />
          {{ expanded ? t("web.translate.showLess") : t("web.translate.showMore") }}
        </button>
      </template>
    </template>
    <slot />
  </div>
</template>

<script setup lang="ts">
import LangBadge from "./LangBadge.vue";
import SynonymList from "./word/SynonymList.vue";
import WordHeadline from "./word/WordHeadline.vue";
import { Check, ChevronDown, Copy, TriangleAlert } from "lucide-vue-next";
import { computed, onBeforeUnmount, ref } from "vue";
import { haptic } from "../lib/haptics";
import { t } from "../lib/i18n";
import { toast } from "../lib/toast";
import type { TranslateTarget } from "../lib/types";
import ExampleList from "./ExampleList.vue";
import StreamText from "./StreamText.vue";

const COPIED_MS = 1800;

/** `stream`: the translate card, typed out as it arrives. */
const props = defineProps<{ translation: TranslateTarget; idPrefix: string; stream?: boolean; part?: "head" | "details" }>();

const expanded = ref(false);
const copied = ref(false);
let copiedTimer: ReturnType<typeof setTimeout> | undefined;

const moreId = computed(() => `${props.idPrefix}-more-${props.translation.lang}`);
const hasMore = computed(
  () => Boolean(props.translation.usageNote) || props.translation.alternatives.length > 0 || props.translation.examples.length > 1,
);
const hasDetails = computed(
  () =>
    hasMore.value ||
    Boolean(props.translation.equivalentNote) ||
    Boolean(props.translation.connotationWarning) ||
    props.translation.examples.length > 0,
);

async function copy(): Promise<void> {
  try {
    await navigator.clipboard.writeText(props.translation.text);
  } catch {
    // Blocked clipboard (an insecure page, a denied permission): say so, or the tap looks ignored.
    toast(t("web.translate.copyFailed"));
    return;
  }
  haptic("success");
  copied.value = true;
  clearTimeout(copiedTimer);
  copiedTimer = setTimeout(() => {
    copied.value = false;
  }, COPIED_MS);
}

onBeforeUnmount(() => clearTimeout(copiedTimer));
</script>
