<template>
  <!-- What is taken now, and its neighbours to add: small print is no place for a finger, and a keyboard has no other way. -->
  <div class="space-y-1 rounded-2xl bg-surface-muted px-3 py-2.5">
    <p ref="taken" tabindex="-1" class="break-words px-1 text-base font-semibold outline-none" :lang="lang">{{ text }}</p>
    <p class="break-words px-1 text-base text-ink-muted" role="status">{{ translation || t("web.photo.translatingWord") }}</p>
    <!-- A row of their own: beside the words they moved to a new line, and the panel jumped, with every word added. -->
    <div v-if="before || after" class="flex justify-between gap-2 pt-1">
      <button v-if="before" type="button" :class="NEIGHBOUR" :aria-label="t('web.photo.addWord', { word: before })" @click="add('before')">
        <Plus class="size-4 shrink-0" aria-hidden="true" /><span class="min-w-0 truncate">{{ before }}</span>
      </button>
      <button v-if="after" type="button" class="ml-auto" :class="NEIGHBOUR" :aria-label="t('web.photo.addWord', { word: after })" @click="add('after')">
        <span class="min-w-0 truncate">{{ after }}</span><Plus class="size-4 shrink-0" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Plus } from "lucide-vue-next";
import { nextTick, useTemplateRef } from "vue";
import { t } from "../vue/i18n";

const props = defineProps<{ text: string; translation: string; lang: string; before: string | null; after: string | null }>();
const emit = defineEmits<{ add: [side: "before" | "after"] }>();

const NEIGHBOUR =
  "state-layer inline-flex min-h-11 min-w-0 items-center gap-1 rounded-xl border border-dashed border-control-line px-2.5 text-sm text-ink-muted";

const taken = useTemplateRef<HTMLElement>("taken");

async function add(side: "before" | "after"): Promise<void> {
  emit("add", side);
  await nextTick();
  // At the edge of a phrase the pressed button is gone, and the focus with it.
  if (!props[side]) taken.value?.focus();
}
</script>
