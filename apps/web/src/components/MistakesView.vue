<template>
  <section class="space-y-6">
    <BackLink href="/learn/" :label="t('web.nav.learn')" />
    <h1 class="page-title">{{ t("web.mistakes.title") }}</h1>

    <p v-if="locked" class="card text-ink-muted">{{ t("web.talk.locked") }}</p>
    <p v-else-if="failed" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
    <div v-else-if="!page" class="card"><MonsterLoader :label="t('web.common.loading')" /></div>

    <template v-else-if="practice">
      <MistakePractice :cards="practice" @answered="mistakes.answered" />
      <button type="button" class="btn-secondary" @click="mistakes.closePractice">{{ t("web.mistakes.backToList") }}</button>
    </template>

    <template v-else>
      <p class="text-base text-ink-muted">{{ t("web.mistakes.intro", { count: page.resolveStreak }) }}</p>

      <div class="card flex flex-wrap items-center gap-4">
        <p class="min-w-0 flex-1 text-xl">
          {{ page.dueCount > 0 ? t("web.mistakes.due", { count: page.dueCount }) : t("web.mistakes.nothingDue") }}
        </p>
        <div v-if="page.dueCount > 0" class="page-action">
          <button type="button" class="btn-primary" :disabled="starting" @click="mistakes.startPractice">
            <Dumbbell class="size-4" aria-hidden="true" />{{ t("web.mistakes.practice") }}
          </button>
        </div>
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
            <ToggleChip
              v-for="option in sourceOptions"
              :key="option.key"
              :pressed="source === option.value"
              @click="mistakes.setSource(option.value)"
            >
              {{ t(option.key) }}
            </ToggleChip>
            <ToggleChip :pressed="resolved" @click="mistakes.toggleResolved">{{ t("web.mistakes.fixed") }}</ToggleChip>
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
          <button v-if="nextOffset !== null" type="button" class="btn-secondary" :disabled="loadingMore" @click="mistakes.more">
            {{ t("web.mistakes.more") }}
          </button>
        </section>
      </template>
    </template>
  </section>
</template>

<script setup lang="ts">
import { Dumbbell } from "lucide-vue-next";
import { computed, onMounted } from "vue";
import { createMistakes, type MistakeSource } from "../client/mistakes";
import { t } from "../vue/i18n";
import { fieldsOf, useScreen } from "../vue/use-screen";
import BackLink from "./BackLink.vue";
import MistakePractice from "./MistakePractice.vue";
import MonsterLoader from "./MonsterLoader.vue";
import ToggleChip from "./ToggleChip.vue";

const mistakes = useScreen(createMistakes);
const { page, items, nextOffset, locked, failed, source, resolved, loadingMore, practice, starting } = fieldsOf(mistakes);

const sourceOptions: { key: string; value: MistakeSource }[] = [
  { key: "web.mistakes.sourceAll", value: undefined },
  { key: "web.mistakes.sourceTalk", value: "conversation" },
  { key: "web.mistakes.sourceGrammar", value: "grammar_check" },
];
const topCount = computed(() => Math.max(1, ...(page.value?.categories.map((row) => row.count) ?? [1])));

// The review page's banner and the talk's review link here ready to practise.
onMounted(() => mistakes.start(new URLSearchParams(window.location.search).get("practice") === "1"));
</script>
