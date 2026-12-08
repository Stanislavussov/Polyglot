<template>
  <section class="space-y-6">
    <a href="/learn/" class="-mb-2 flex w-fit min-h-11 items-center text-sm text-ink-muted hover:underline">{{ t("web.learn.back") }}</a>
    <h1 class="page-title">{{ t("web.mistakes.title") }}</h1>

    <p v-if="locked" class="card text-ink-muted">{{ t("web.talk.locked") }}</p>
    <p v-else-if="failed" role="alert" class="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
    <div v-else-if="!page" class="card"><MonsterLoader :label="t('web.common.loading')" /></div>

    <template v-else-if="practice">
      <MistakePractice :cards="practice" @answered="changed = true" />
      <button type="button" class="btn-secondary" @click="closePractice">{{ t("web.mistakes.backToList") }}</button>
    </template>

    <template v-else>
      <p class="text-base text-ink-muted">{{ t("web.mistakes.intro", { count: page.resolveStreak }) }}</p>

      <div class="card flex flex-wrap items-center gap-4">
        <p class="min-w-0 flex-1 text-xl">
          {{ page.dueCount > 0 ? t("web.mistakes.due", { count: page.dueCount }) : t("web.mistakes.nothingDue") }}
        </p>
        <button v-if="page.dueCount > 0" type="button" class="btn-primary" :disabled="starting" @click="startPractice">
          <Dumbbell class="size-4" aria-hidden="true" />{{ t("web.mistakes.practice") }}
        </button>
      </div>

      <p v-if="page.totals.open + page.totals.resolved === 0" class="text-ink-muted">{{ t("web.mistakes.empty") }}</p>

      <template v-else>
        <section v-if="page.categories.length > 0" class="space-y-3">
          <h2 class="text-2xl font-semibold">{{ t("web.mistakes.often") }}</h2>
          <ul class="card space-y-3">
            <li v-for="row in page.categories.slice(0, 5)" :key="row.category" class="space-y-1">
              <div class="flex items-baseline justify-between gap-3 text-base">
                <span class="min-w-0">{{ row.label }}</span>
                <span class="shrink-0 text-sm text-ink-muted">{{ row.count }}</span>
              </div>
              <div class="h-2 rounded-full bg-surface-muted" aria-hidden="true">
                <div class="h-2 rounded-full bg-primary" :style="{ width: `${(row.count / topCount) * 100}%` }" />
              </div>
            </li>
          </ul>
        </section>

        <section class="space-y-3">
          <h2 class="text-2xl font-semibold">{{ t(resolved ? "web.mistakes.fixed" : "web.mistakes.open") }}</h2>
          <div class="flex flex-wrap gap-2" role="group" :aria-label="t('web.mistakes.filter')">
            <button
              v-for="option in sourceOptions"
              :key="option.key"
              type="button"
              class="btn-secondary"
              :aria-pressed="source === option.value"
              :class="source === option.value ? '!bg-primary-soft !text-primary-soft-fg' : ''"
              @click="setSource(option.value)"
            >
              <Check v-if="source === option.value" class="size-4" aria-hidden="true" />{{ t(option.key) }}
            </button>
            <button type="button" class="btn-secondary" :aria-pressed="resolved" @click="toggleResolved">
              <Check v-if="resolved" class="size-4" aria-hidden="true" />{{ t("web.mistakes.fixed") }}
            </button>
          </div>
          <p v-if="items.length === 0" class="text-ink-muted">{{ t("web.mistakes.noneHere") }}</p>
          <ul v-else class="space-y-3">
            <li v-for="item in items" :key="item.id" class="card space-y-2 !p-4 [overflow-wrap:anywhere]">
              <p class="text-sm text-ink-muted">
                {{ item.categoryLabel }} · {{ t(item.source === "conversation" ? "web.mistakes.fromTalk" : "web.mistakes.fromGrammar") }}
              </p>
              <p class="text-xl"><s>{{ item.fragment }}</s> → <b>{{ item.correction }}</b></p>
              <p class="text-base text-ink-muted">{{ item.context }}</p>
              <p class="text-base">{{ item.explanation }}</p>
            </li>
          </ul>
          <button v-if="nextOffset !== null" type="button" class="btn-secondary" :disabled="loadingMore" @click="more">
            {{ t("web.mistakes.more") }}
          </button>
        </section>
      </template>
    </template>
  </section>
</template>

<script setup lang="ts">
import { Check, Dumbbell } from "lucide-vue-next";
import { computed, onMounted, ref } from "vue";
import { ApiError } from "../lib/api";
import { t } from "../lib/i18n";
import { type MistakeCard, type MistakesPage, talkApi } from "../lib/talk-api";
import MistakePractice from "./MistakePractice.vue";
import MonsterLoader from "./MonsterLoader.vue";

type Source = "conversation" | "grammar_check" | undefined;

const page = ref<MistakesPage | null>(null);
const items = ref<MistakeCard[]>([]);
const nextOffset = ref<number | null>(null);
const locked = ref(false);
const failed = ref(false);
const source = ref<Source>(undefined);
const resolved = ref(false);
const loadingMore = ref(false);
const practice = ref<MistakeCard[] | null>(null);
const starting = ref(false);
const changed = ref(false);

const sourceOptions: { key: string; value: Source }[] = [
  { key: "web.mistakes.sourceAll", value: undefined },
  { key: "web.mistakes.sourceTalk", value: "conversation" },
  { key: "web.mistakes.sourceGrammar", value: "grammar_check" },
];
const topCount = computed(() => Math.max(1, ...(page.value?.categories.map((row) => row.count) ?? [1])));

async function load(): Promise<void> {
  try {
    const next = await talkApi.mistakes({ source: source.value, resolved: resolved.value });
    page.value = next;
    items.value = next.items;
    nextOffset.value = next.nextOffset;
  } catch (err) {
    if (err instanceof ApiError && err.code === "feature_locked") locked.value = true;
    else failed.value = true;
  }
}

async function more(): Promise<void> {
  if (nextOffset.value === null) return;
  loadingMore.value = true;
  try {
    const next = await talkApi.mistakes({ source: source.value, resolved: resolved.value, offset: nextOffset.value });
    items.value = [...items.value, ...next.items];
    nextOffset.value = next.nextOffset;
  } finally {
    loadingMore.value = false;
  }
}

function setSource(value: Source): void {
  source.value = value;
  void load();
}

function toggleResolved(): void {
  resolved.value = !resolved.value;
  void load();
}

async function startPractice(): Promise<void> {
  starting.value = true;
  try {
    practice.value = (await talkApi.dueMistakes()).items;
  } catch {
    failed.value = true;
  } finally {
    starting.value = false;
  }
}

async function closePractice(): Promise<void> {
  practice.value = null;
  if (changed.value) await load();
  changed.value = false;
}

onMounted(async () => {
  await load();
  // The review page's banner and the talk's review link here ready to practise.
  if (new URLSearchParams(window.location.search).get("practice") === "1" && page.value && page.value.dueCount > 0) {
    await startPractice();
  }
});
</script>
