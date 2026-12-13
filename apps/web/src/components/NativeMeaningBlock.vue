<template>
  <div v-if="fold.lead" class="border-t border-line pt-4">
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
import { computed, ref } from "vue";
import { nativeFold } from "../lib/card-order";
import { t } from "../lib/i18n";
import type { EntryDetail } from "../lib/types";
import ExampleList from "./ExampleList.vue";
import ShowMoreToggle from "./ShowMoreToggle.vue";

const props = defineProps<{ meaning: string | null; usage: EntryDetail["sourceUsage"]; idPrefix: string }>();

const expanded = ref(false);
const moreId = computed(() => `${props.idPrefix}-native-more`);
const fold = computed(() => nativeFold(props.meaning, props.usage));
</script>
