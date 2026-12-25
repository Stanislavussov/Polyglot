<template>
  <section class="space-y-6">
    <h1 class="page-title">{{ t("web.learn.hub.path.title") }}</h1>

    <LevelTest v-if="testing" :key="testing" :lang="testing" @done="show(testing)" @close="close" />
    <div v-else-if="failed && !languages" class="space-y-4">
      <p role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
      <button type="button" class="btn-secondary" @click="load">{{ t("web.common.retry") }}</button>
    </div>
    <div v-else-if="!languages" class="card"><MonsterLoader :label="t('web.common.loading')" /></div>
    <p v-else-if="languages.length === 0" class="card text-base text-ink-muted">{{ t("web.path.level.none") }}</p>

    <template v-else>
      <p v-if="languages.some(({ level }) => !level)" class="text-base text-ink-muted">{{ t("web.path.level.intro") }}</p>
      <p v-if="failed" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
      <article v-for="item in languages" :key="item.lang" class="card space-y-4">
        <LangBadge :code="item.lang" />
        <template v-if="item.level">
          <div class="space-y-2">
            <h2 :id="`level-${item.lang}`" tabindex="-1" class="text-2xl font-semibold outline-none">{{ item.level.title }}</h2>
            <p class="text-base">{{ item.level.text }}</p>
          </div>
          <p class="text-sm text-ink-muted">{{ item.opensAt ? t("web.path.level.wait", { date: longDate(item.opensAt) }) : t("web.path.level.scope") }}</p>
          <button v-if="!item.opensAt" type="button" class="btn-secondary" @click="testing = item.lang">{{ t("web.path.level.again") }}</button>
        </template>
        <div v-else class="flex flex-wrap gap-3">
          <button type="button" class="btn-primary" :disabled="saving" @click="testing = item.lang">{{ t("web.path.level.title") }}</button>
          <button type="button" class="btn-secondary" :disabled="saving" @click="beginner(item.lang)">{{ t("web.path.level.beginner") }}</button>
        </div>
      </article>
    </template>
  </section>
</template>

<script setup lang="ts">
import { nextTick, onMounted, ref } from "vue";
import { api } from "../lib/api";
import { markStep } from "../lib/first-steps";
import { t } from "../lib/i18n";
import { longDate } from "../lib/long-date";
import { me } from "../lib/me-store";
import type { PathLanguage } from "../lib/types";
import LangBadge from "./LangBadge.vue";
import LevelTest from "./LevelTest.vue";
import MonsterLoader from "./MonsterLoader.vue";

const languages = ref<PathLanguage[] | null>(null);
const testing = ref<string | null>(null);
const failed = ref(false);
const saving = ref(false);

async function load(): Promise<void> {
  failed.value = false;
  try {
    languages.value = (await api.path()).languages;
  } catch {
    failed.value = true;
  }
}

/** Focus follows to the result that took the place of what was pressed. */
async function show(lang: string): Promise<void> {
  if (me.value) me.value.offersLevelTest = false;
  markStep("levelTested");
  // Read first, then swap: the old card must not flash between the last question and the result.
  await load();
  testing.value = null;
  await nextTick();
  document.getElementById(`level-${lang}`)?.focus();
}

function close(): void {
  testing.value = null;
}

async function beginner(lang: string): Promise<void> {
  saving.value = true;
  failed.value = false;
  try {
    await api.levelStep(lang, "new");
    await show(lang);
  } catch {
    failed.value = true;
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>
