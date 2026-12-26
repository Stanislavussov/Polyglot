<template>
  <section id="history" ref="root" class="card mt-6" aria-labelledby="history-title">
    <div class="flex items-start justify-between gap-3">
      <h2 id="history-title" class="min-w-0 text-xl font-semibold">{{ t("web.extension.history.title") }}</h2>
      <button
        v-if="items.length > 0"
        type="button"
        class="-mr-2 -mt-2 min-h-11 shrink-0 rounded-full px-2 text-sm font-semibold text-primary state-layer"
        @click="clear"
      >
        {{ t("web.translate.clearHistory") }}
      </button>
    </div>
    <p v-if="loaded" class="mt-1 text-sm text-ink-muted">
      {{ t(items.length > 0 ? "web.extension.history.hint" : "web.extension.history.empty") }}
    </p>

    <ul v-if="items.length > 0" class="mt-4 divide-y divide-line">
      <li v-for="item in items" :key="item.id" class="flex items-start gap-2 py-3">
        <div class="min-w-0 flex-1 break-words">
          <p class="text-base">
            <strong class="font-semibold">{{ item.text }}</strong>
            <span v-if="item.translation" class="text-ink-muted"> — {{ item.translation }}</span>
          </p>
          <p v-if="item.context" class="mt-1 text-sm">{{ item.context }}</p>
          <p class="text-sm text-ink-muted">
            {{ longDate(item.lookedUpAt, lang) }}
            <a v-if="item.url" :href="item.url" target="_blank" rel="noopener noreferrer" class="block truncate py-2 text-primary underline underline-offset-2">
              {{ item.title || hostOf(item.url) }}
            </a>
          </p>
        </div>
        <button
          type="button"
          class="inline-flex size-11 shrink-0 items-center justify-center text-ink-muted hover:text-danger"
          :aria-label="t('web.translate.removeFromHistory', { word: item.text })"
          :title="t('web.translate.removeFromHistory', { word: item.text })"
          @click="forget(item.id)"
        >
          <Trash2 class="size-4" aria-hidden="true" />
        </button>
      </li>
    </ul>
    <button v-if="more" type="button" class="btn-secondary mt-4" :disabled="busy" @click="run(loadMore)">{{ t("web.translate.showMore") }}</button>
    <p v-if="failed" role="alert" class="mt-4 rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
  </section>
</template>

<script setup lang="ts">
import { Trash2 } from "lucide-vue-next";
import { nextTick, onMounted, ref } from "vue";
import { api } from "../platform/api";
import { lang, t } from "../vue/i18n";
import { longDate } from "../lib/format";
import type { ExtensionHistoryPage } from "../lib/types";

const items = ref<ExtensionHistoryPage["items"]>([]);
const more = ref(false);
const loaded = ref(false);
const busy = ref(false);
const failed = ref(false);
const root = ref<HTMLElement | null>(null);

const hostOf = (url: string) => new URL(url).hostname;

async function run(action: () => Promise<void>): Promise<void> {
  busy.value = true;
  failed.value = false;
  try {
    await action();
  } catch {
    failed.value = true;
  } finally {
    busy.value = false;
  }
}

async function loadMore(): Promise<void> {
  const page = await api.extensionHistory(items.value.at(-1)?.id);
  items.value.push(...page.items);
  more.value = page.more;
  loaded.value = true;
}

const forget = (id: number) =>
  run(async () => {
    await api.forgetExtensionWord(id);
    items.value = items.value.filter((item) => item.id !== id);
  });

const clear = () =>
  run(async () => {
    await api.clearExtensionHistory();
    items.value = [];
    more.value = false;
  });

onMounted(async () => {
  await run(loadMore);
  if (window.location.hash !== "#history") return;
  // The browser looked for this place before it was drawn.
  await nextTick();
  root.value?.scrollIntoView();
});
</script>
