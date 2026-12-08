<template>
  <div :class="[{ 'stream-in': stream }, lead ? '' : 'border-t border-line pt-4']">
    <WordEyebrow v-if="!lead" :code="translation.lang" />
    <div :class="[lead ? '' : 'mt-1', 'flex items-center justify-between gap-3']">
      <WordHeadline class="flex-1" tone="primary" :text="translation.text" :stream="stream">
        <template #after>
          <!-- Capped: it sits in the headline's unbreakable tail, and a long label pushed the card past a phone screen. -->
          <span v-if="translation.expressionType" class="inline-block max-w-40 truncate rounded-full bg-primary-soft px-2 py-0.5 align-middle text-sm font-medium text-primary-soft-fg" :title="translation.expressionType">{{ translation.expressionType }}</span>
          <!-- Sound sits right after the word, the same as on the review card's headword. -->
          <slot name="speak" />
        </template>
      </WordHeadline>
      <div class="flex shrink-0 gap-2">
        <button
          type="button"
          class="btn-secondary !min-h-11 min-w-11 gap-1.5 !px-2.5 sm:!min-h-9 sm:min-w-0"
          :aria-label="t('web.translate.copyLabel', { text: translation.text })"
          @click="copy"
        >
          <Check v-if="copied" class="size-4" aria-hidden="true" />
          <Copy v-else class="size-4" aria-hidden="true" />
          <span class="hidden sm:inline">{{ copied ? t("web.translate.copied") : t("web.translate.copy") }}</span>
        </button>
      </div>
    </div>

    <p v-if="translation.equivalentNote" class="mt-2 text-base text-ink-muted"><StreamText v-if="stream" :text="translation.equivalentNote" /><template v-else>{{ translation.equivalentNote }}</template></p>
    <p v-if="translation.connotationWarning" class="mt-2 flex items-start gap-2 rounded-xl bg-warning-soft px-3 py-2 text-base text-warning-fg">
      <TriangleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <StreamText v-if="stream" :text="translation.connotationWarning" /><template v-else>{{ translation.connotationWarning }}</template>
    </p>
    <ul v-if="translation.synonyms.length > 0" class="mt-3 flex flex-wrap gap-2" :aria-label="t('web.translate.synonyms')">
      <li v-for="synonym in translation.synonyms" :key="synonym" class="rounded-full bg-primary-soft px-3 py-1 text-base text-primary-soft-fg" :class="{ 'stream-in': stream }">
        {{ synonym }}
      </li>
    </ul>
    <ExampleList class="mt-3" :examples="translation.examples.slice(0, 1)" :stream="stream" />

    <template v-if="hasMore">
      <div v-if="expanded" :id="moreId" class="mt-3 space-y-3">
        <p v-if="translation.usageNote" class="text-base">{{ translation.usageNote }}</p>
        <div v-if="translation.alternatives.length > 0">
          <h3 class="text-sm font-semibold uppercase tracking-wide text-ink-muted">{{ t("web.translate.alternatives") }}</h3>
          <ul class="mt-1 flex flex-wrap gap-2">
            <li v-for="alternative in translation.alternatives" :key="alternative" class="rounded-full border border-line px-3 py-1 text-base">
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
    <slot />
  </div>
</template>

<script setup lang="ts">
import WordEyebrow from "./word/WordEyebrow.vue";
import WordHeadline from "./word/WordHeadline.vue";
import { Check, ChevronDown, Copy, TriangleAlert } from "lucide-vue-next";
import { computed, onBeforeUnmount, ref } from "vue";
import { haptic } from "../lib/haptics";
import { t } from "../lib/i18n";
import { toast } from "../lib/toast";
import { languageName } from "../lib/settings-store";
import type { TranslateTarget } from "../lib/types";
import ExampleList from "./ExampleList.vue";
import StreamText from "./StreamText.vue";

const COPIED_MS = 1800;

/** `stream`: the translate card, typed out as it arrives. `lead`: the answer itself, set right under the word with no label. */
const props = defineProps<{ translation: TranslateTarget; idPrefix: string; stream?: boolean; lead?: boolean }>();

const expanded = ref(false);
const copied = ref(false);
let copiedTimer: ReturnType<typeof setTimeout> | undefined;

const moreId = computed(() => `${props.idPrefix}-more-${props.translation.lang}`);
const hasMore = computed(
  () => Boolean(props.translation.usageNote) || props.translation.alternatives.length > 0 || props.translation.examples.length > 1,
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
