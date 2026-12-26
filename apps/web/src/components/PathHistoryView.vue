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
      <h2 :id="`month-${month}`" tabindex="-1" class="scroll-mt-24 text-2xl font-semibold outline-none first-letter:uppercase">{{ monthAndYear(`${month}-15`, spoken) }}</h2>
      <p v-if="days.length === 0" class="mt-2 text-base text-ink-muted">{{ t("web.path.history.empty") }}</p>
      <article v-for="{ day, items } in days" :key="day" class="card mt-4 !pb-3" :aria-labelledby="`day-${day}`">
        <h3 :id="`day-${day}`" class="text-xl font-bold first-letter:uppercase">{{ weekdayAndDate(day, spoken) }}</h3>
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
      <button type="button" class="btn-secondary mt-3" @click="history.read">{{ t("web.common.retry") }}</button>
    </div>
    <button v-else-if="earlier" type="button" class="btn-secondary mt-6" :disabled="busy" @click="more">{{ t("web.path.history.earlier") }}</button>
  </section>
</template>

<script setup lang="ts">
import { Award } from "lucide-vue-next";
import { computed, nextTick, onMounted } from "vue";
import { createPathHistory, langsOf } from "../client/path-history";
import { monthAndYear, weekdayAndDate } from "../lib/format";
import { lang as spoken, t } from "../vue/i18n";
import { languageName } from "../vue/settings";
import { pathTitle } from "../vue/study-way";
import { fieldsOf, useScreen } from "../vue/use-screen";
import BackLink from "./BackLink.vue";
import PathHistoryRow from "./PathHistoryRow.vue";

const history = useScreen(createPathHistory);
const { busy, failed, months } = fieldsOf(history);
const earlier = computed(history.earlier);
const severalLanguages = computed(history.severalLanguages);

async function more(): Promise<void> {
  if (!(await history.read())) return;
  await nextTick();
  document.getElementById(`month-${months.value.at(-1)?.month}`)?.focus();
}

onMounted(history.read);
</script>
