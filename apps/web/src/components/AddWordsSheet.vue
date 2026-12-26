<template>
  <!-- Fills a dictionary from the learner's others. A word is one, dictionaries only point at it: nothing is copied or moved. -->
  <BottomSheet :open="open" @close="emit('close')">
    <template #title>{{ t("web.dictionaries.addWords") }}</template>
    <p class="text-base">{{ t("web.dictionaries.addWordsHint") }}</p>
    <div class="mt-4 grid gap-3 sm:grid-cols-2">
      <div v-if="sources.length > 1" class="min-w-0">
        <label class="mb-1 block text-sm font-medium" for="add-words-from">{{ t("web.dictionaries.from") }}</label>
        <AppSelect id="add-words-from" v-model="sourceId" :options="sources" />
      </div>
      <div class="min-w-0">
        <label class="mb-1 block text-sm font-medium" for="add-words-search">{{ t("web.dictionary.search") }}</label>
        <input id="add-words-search" v-model="query" type="search" maxlength="100" class="field" />
      </div>
    </div>

    <div v-if="failed" class="mt-4">
      <p role="alert" class="text-sm text-danger">{{ t("web.common.error") }}</p>
      <button type="button" class="btn-secondary mt-3" @click="words.retry">{{ t("web.common.retry") }}</button>
    </div>
    <MonsterLoader v-else-if="loading && items.length === 0" class="mt-4" :label="t('web.common.loading')" />
    <p v-else-if="items.length === 0" role="status" class="mt-4 text-base text-ink-muted">
      {{ t(query.trim() || !source?.count ? "web.dictionary.empty" : "web.dictionaries.allAdded") }}
    </p>

    <ul v-if="items.length > 0" class="mt-4 space-y-2" :aria-busy="loading">
      <li v-for="item in items" :key="item.id">
        <label class="choice">
          <input type="checkbox" class="size-5 shrink-0" :checked="picked.has(item.id)" @change="words.toggle(item.id)" />
          <LangFlag :code="item.sourceLang" />
          <span class="min-w-0 flex-1 break-words">
            <span class="block text-base font-semibold">{{ item.original }}</span>
            <span class="block">{{ item.translations.map(({ text }) => text).join(" · ") }}</span>
          </span>
        </label>
      </li>
    </ul>
    <button v-if="!failed && items.length < total" ref="more" type="button" class="btn-secondary mt-3" :disabled="loading" @click="words.more">
      {{ t("web.translate.showMore") }}
    </button>

    <template #footer>
      <button type="button" class="btn-primary w-full sm:w-auto" :disabled="saving || picked.size === 0" @click="words.add">
        <Plus class="size-5" aria-hidden="true" />{{ picked.size > 0 ? t("web.dictionaries.addCount", { n: picked.size }) : t("web.dictionaries.addWords") }}
      </button>
    </template>
  </BottomSheet>
</template>

<script setup lang="ts">
import { Plus } from "lucide-vue-next";
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { createAddWords } from "../client/add-words";
import type { Dictionary } from "../lib/types";
import { t } from "../vue/i18n";
import { fieldsOf, useScreen } from "../vue/use-screen";
import AppSelect from "./AppSelect.vue";
import BottomSheet from "./BottomSheet.vue";
import LangFlag from "./LangFlag.vue";
import MonsterLoader from "./MonsterLoader.vue";

/** `others`: the learner's dictionaries to take words from. */
const props = defineProps<{ open: boolean; dictionaryId: number; others: Dictionary[] }>();
const emit = defineEmits<{ close: []; added: [] }>();

const words = useScreen(createAddWords, () => {
  emit("added");
  emit("close");
});
const { items, total, loading, failed, saving, picked, ...fields } = fieldsOf(words);
const query = computed({ get: () => fields.query.value, set: words.search });
const sourceId = computed({ get: () => fields.sourceId.value, set: (id) => id !== undefined && words.setSource(id) });

const sources = computed(() =>
  props.others.map(({ id, icon, name }) => ({ value: id, label: icon ? `${icon} ${name}` : name })),
);
const source = computed(() => props.others.find(({ id }) => id === sourceId.value));

watch(
  () => props.open,
  (open) => {
    if (open) words.open({ dictionaryId: props.dictionaryId, others: props.others });
    else words.close();
  },
);

// The whole dictionary scrolls by without a press; the button stays for the keyboard and a slow network.
const more = ref<HTMLElement | null>(null);
const nearEnd = new IntersectionObserver(([entry]) => {
  if (entry?.isIntersecting) words.more();
});
// Observed anew after each page: a button still in view would not report again.
watch(
  [more, items],
  ([button]) => {
    nearEnd.disconnect();
    if (button) nearEnd.observe(button);
  },
  { flush: "post" },
);
onBeforeUnmount(() => nearEnd.disconnect());
</script>
