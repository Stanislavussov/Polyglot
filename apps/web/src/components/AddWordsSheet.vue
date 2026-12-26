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
      <button type="button" class="btn-secondary mt-3" @click="load(page)">{{ t("web.common.retry") }}</button>
    </div>
    <MonsterLoader v-else-if="loading && items.length === 0" class="mt-4" :label="t('web.common.loading')" />
    <p v-else-if="items.length === 0" role="status" class="mt-4 text-base text-ink-muted">
      {{ t(query.trim() || !source?.count ? "web.dictionary.empty" : "web.dictionaries.allAdded") }}
    </p>

    <ul v-if="items.length > 0" class="mt-4 space-y-2" :aria-busy="loading">
      <li v-for="item in items" :key="item.id">
        <label class="choice">
          <input type="checkbox" class="size-5 shrink-0" :checked="picked.has(item.id)" @change="toggle(item.id)" />
          <LangFlag :code="item.sourceLang" />
          <span class="min-w-0 flex-1 break-words">
            <span class="block text-base font-semibold">{{ item.original }}</span>
            <span class="block">{{ item.translations.map(({ text }) => text).join(" · ") }}</span>
          </span>
        </label>
      </li>
    </ul>
    <button v-if="!failed && items.length < total" ref="more" type="button" class="btn-secondary mt-3" :disabled="loading" @click="load(page + 1)">
      {{ t("web.translate.showMore") }}
    </button>

    <template #footer>
      <button type="button" class="btn-primary w-full sm:w-auto" :disabled="saving || picked.size === 0" @click="add">
        <Plus class="size-5" aria-hidden="true" />{{ picked.size > 0 ? t("web.dictionaries.addCount", { n: picked.size }) : t("web.dictionaries.addWords") }}
      </button>
    </template>
  </BottomSheet>
</template>

<script setup lang="ts">
import { Plus } from "lucide-vue-next";
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { api } from "../platform/api";
import { MAX_SHARED_WORDS } from "../lib/dictionary-limits";
import { t } from "../vue/i18n";
import { toast } from "../vue/toast";
import type { Dictionary, DictionaryItem } from "../lib/types";
import AppSelect from "./AppSelect.vue";
import BottomSheet from "./BottomSheet.vue";
import LangFlag from "./LangFlag.vue";
import MonsterLoader from "./MonsterLoader.vue";

const SEARCH_DEBOUNCE_MS = 300;

/** `others`: the learner's dictionaries to take words from. */
const props = defineProps<{ open: boolean; dictionaryId: number; others: Dictionary[] }>();
const emit = defineEmits<{ close: []; added: [] }>();

const sourceId = ref<number>();
const query = ref("");
const items = ref<DictionaryItem[]>([]);
const total = ref(0);
const page = ref(1);
const loading = ref(false);
const failed = ref(false);
const saving = ref(false);
// Kept while the learner searches and changes the source, so one visit can gather words from everywhere.
const picked = ref(new Set<number>());

// The whole dictionary scrolls by without a press; the button stays for the keyboard and a slow network.
const more = ref<HTMLElement | null>(null);
const nearEnd = new IntersectionObserver(([entry]) => {
  if (entry?.isIntersecting && !loading.value) void load(page.value + 1);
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

const sources = computed(() =>
  props.others.map(({ id, icon, name }) => ({ value: id, label: icon ? `${icon} ${name}` : name })),
);
const source = computed(() => props.others.find(({ id }) => id === sourceId.value));

// A stale answer must not replace a newer one when the learner types fast.
let requestId = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

const shown = (): string => `${sourceId.value}:${query.value.trim()}`;
let loaded = "";

async function load(next: number): Promise<void> {
  loaded = shown();
  const id = ++requestId;
  page.value = next;
  if (next === 1) items.value = [];
  loading.value = true;
  failed.value = false;
  try {
    const found = await api.dictionary({
      q: query.value.trim(),
      sort: "recent",
      page: next,
      dictionary: sourceId.value,
      notIn: props.dictionaryId,
    });
    if (id !== requestId) return;
    items.value = [...items.value, ...found.items];
    total.value = found.total;
  } catch {
    if (id === requestId) failed.value = true;
  } finally {
    if (id === requestId) loading.value = false;
  }
}

function toggle(id: number): void {
  const next = new Set(picked.value);
  if (!next.delete(id)) next.add(id);
  picked.value = next;
}

async function add(): Promise<void> {
  saving.value = true;
  try {
    const { added, full } = await api.addWords(props.dictionaryId, [...picked.value]);
    toast(full ? t("web.shared.someWordsFull", { n: MAX_SHARED_WORDS }) : t("web.dictionaries.addedCount", { n: added }));
    emit("added");
    emit("close");
  } catch {
    toast(t("web.common.error"));
  } finally {
    saving.value = false;
  }
}

watch(
  () => props.open,
  (open) => {
    clearTimeout(timer);
    if (!open) return;
    picked.value = new Set();
    query.value = "";
    // The default dictionary holds every word.
    sourceId.value = (props.others.find(({ isDefault }) => isDefault) ?? props.others[0])?.id;
    void load(1);
  },
);

watch([query, sourceId], ([, from], [, before]) => {
  clearTimeout(timer);
  // Opening sets both and loads by itself.
  if (!props.open || shown() === loaded) return;
  timer = setTimeout(() => void load(1), from === before ? SEARCH_DEBOUNCE_MS : 0);
});

onBeforeUnmount(() => {
  clearTimeout(timer);
  nearEnd.disconnect();
});
</script>
