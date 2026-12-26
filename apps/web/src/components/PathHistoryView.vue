<template>
  <!-- The whole climb, day by day: what was done and what came of it. No sums and no comparison: it is a diary, not a report. -->
  <section>
    <BackLink href="/path/" :label="t(pathTitle)" />
    <h1 class="page-title mt-2">{{ t("web.path.history.title") }}</h1>
    <a href="/progress/" class="btn-secondary mt-4"><Award class="size-5" aria-hidden="true" />{{ t("web.nav.progress") }}</a>

    <div v-if="months.length === 0 && !failed" class="mt-6 space-y-4" role="status" :aria-label="t('web.common.loading')">
      <div v-for="height in ['h-32', 'h-24', 'h-40']" :key="height" class="card"><div :class="['skeleton rounded-xl', height]" /></div>
    </div>
    <section v-for="{ month, days } in months" :key="month" class="mt-8" :aria-labelledby="`month-${month}`">
      <h2 :id="`month-${month}`" tabindex="-1" class="scroll-mt-24 text-2xl font-semibold outline-none first-letter:uppercase">{{ monthAndYear(`${month}-15`) }}</h2>
      <p v-if="days.length === 0" class="mt-2 text-base text-ink-muted">{{ t("web.path.history.empty") }}</p>
      <article v-for="{ day, items } in days" :key="day" class="card mt-4 !pb-3" :aria-labelledby="`day-${day}`">
        <h3 :id="`day-${day}`" class="text-xl font-bold first-letter:uppercase">{{ weekdayAndDate(day) }}</h3>
        <ul class="mt-2">
          <PathHistoryRow v-for="(item, index) in items" :key="index" :item="item" :names-language="severalLanguages" />
        </ul>
        <div v-if="langsOf(items).length > 0" class="mb-2 mt-2 flex flex-wrap gap-2">
          <a v-for="lang in langsOf(items)" :key="lang" :href="`/review/?day=${day}&lang=${lang}`" class="btn-secondary max-w-full whitespace-normal text-center">
            {{ t("web.path.history.again") }}{{ severalLanguages ? ` · ${languageName(lang)}` : "" }}
          </a>
        </div>
      </article>
    </section>

    <div v-if="failed" class="card mt-6">
      <p role="alert" class="text-base">{{ t("web.common.error") }}</p>
      <button type="button" class="btn-secondary mt-3" @click="read">{{ t("web.common.retry") }}</button>
    </div>
    <button v-else-if="earlier" type="button" class="btn-secondary mt-6" :disabled="busy" @click="more">{{ t("web.path.history.earlier") }}</button>
  </section>
</template>

<script setup lang="ts">
import { Award } from "lucide-vue-next";
import { computed, nextTick, onMounted, ref } from "vue";
import { api } from "../lib/api";
import { t } from "../lib/i18n";
import { pathTitle } from "../lib/path-choice";
import { monthAndYear, weekdayAndDate } from "../lib/long-date";
import type { PathHistory, PathHistoryItem } from "../lib/types";
import { languageName } from "../lib/settings-store";
import { pathSaved } from "../lib/use-path";
import BackLink from "./BackLink.vue";
import PathHistoryRow from "./PathHistoryRow.vue";

const months = ref<PathHistory[]>([]);
const failed = ref(false);
const busy = ref(false);
const earlier = computed(() => months.value.at(-1)?.earlier ?? null);
const severalLanguages = computed(() => {
  const items = months.value.flatMap(({ days }) => days.flatMap((day) => day.items));
  return new Set(items.flatMap((item) => ("lang" in item ? [item.lang] : []))).size > 1;
});

/** The languages whose words were studied that day. */
const langsOf = (items: PathHistoryItem[]): string[] => [...new Set(items.flatMap((item) => ("words" in item ? [item.lang] : [])))];

async function read(): Promise<boolean> {
  if (busy.value) return false;
  busy.value = true;
  failed.value = false;
  try {
    // A scene ended a moment ago is still on its way there.
    await pathSaved();
    months.value = [...months.value, await api.pathHistory(earlier.value ?? undefined)];
    return true;
  } catch {
    failed.value = true;
    return false;
  } finally {
    busy.value = false;
  }
}

async function more(): Promise<void> {
  if (!(await read())) return;
  await nextTick();
  document.getElementById(`month-${months.value.at(-1)?.month}`)?.focus();
}

onMounted(read);
</script>
