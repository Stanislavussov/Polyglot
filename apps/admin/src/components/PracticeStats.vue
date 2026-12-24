<template>
  <div class="mt-6 space-y-8">
    <div class="flex gap-2">
      <button
        v-for="option in DAYS"
        :key="option"
        :class="[
          'rounded-md px-3 py-1 text-sm font-medium transition-colors',
          days === option ? 'bg-blue-100 text-blue-700' : 'text-gray-500 hover:bg-gray-100 hover:text-gray-700',
        ]"
        :aria-pressed="days === option"
        @click="load(option)"
      >
        {{ option }}d
      </button>
    </div>

    <p v-if="loading" class="rounded-xl border border-gray-200 bg-white px-6 py-10 text-center text-sm text-gray-500">
      Loading...
    </p>
    <p v-else-if="error" class="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{{ error }}</p>

    <template v-else>
      <section
        v-for="table in tables"
        :key="table.title"
        class="overflow-x-auto rounded-xl border border-gray-200 bg-white p-6 shadow-sm"
      >
        <h2 class="text-lg font-semibold text-gray-900">{{ table.title }}</h2>
        <p class="text-sm text-gray-500">{{ table.hint }}</p>
        <p v-if="table.rows.length === 0" class="mt-6 text-sm text-gray-500">Nothing recorded in this window.</p>
        <table v-else class="mt-6 w-full text-sm">
          <thead>
            <tr class="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-500">
              <th
                v-for="(column, index) in table.columns"
                :key="column"
                class="pb-2 pr-4 font-medium last:pr-0"
                :class="{ 'text-right': index > 0 }"
              >
                {{ column }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in table.rows" :key="row[0]" class="border-b border-gray-100 last:border-0">
              <td
                v-for="(cell, index) in row"
                :key="index"
                class="py-2 pr-4 [overflow-wrap:anywhere] last:pr-0"
                :class="index > 0 ? 'text-right text-gray-700' : 'font-medium text-gray-900'"
              >
                {{ cell }}
              </td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { type PracticeStatsResponse, practiceStats } from "../lib/api";

const DAYS = [7, 30, 90, 365];
const STEPS = ["opened", "started", "finished", "saved"] as const;
// `word_review_log.session_type`: cards kept the names they had before there were games.
const WHERE: Record<string, string> = { web: "cards", flashcard: "bot.cards" };

const days = ref(30);
const data = ref<PracticeStatsResponse | null>(null);
const loading = ref(true);
const error = ref("");

const percent = (part: number, whole: number): string => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "—");

/** People, with times in brackets; kids mode has times only, as nobody is named there. */
function stepCell(mode: string, step: string): string {
  const row = data.value?.steps.find((r) => r.mode === mode && r.event === `practice.${step}`);
  if (!row) return "—";
  return row.users > 0 ? `${row.users} (${row.count})` : `(${row.count})`;
}

function times(mode: string, step: string): number {
  return data.value?.steps.find((r) => r.mode === mode && r.event === `practice.${step}`)?.count ?? 0;
}

const modes = computed(() =>
  [...new Set(data.value?.steps.map((row) => row.mode))].sort((a, b) => times(b, "started") - times(a, "started")),
);

const tables = computed(() => [
  {
    title: "Funnel",
    hint: "People, with times in brackets. Finished means the end of a game, or the result a mode gives. Kids mode is counted without people. In the bot, opening is counted as commands on Product Metrics.",
    columns: ["Mode", "Opened", "Started", "Finished", "Finished of started", "Saved a word"],
    rows: modes.value.map((mode) => [
      mode,
      ...STEPS.slice(0, 3).map((step) => stepCell(mode, step)),
      percent(times(mode, "finished"), times(mode, "started")),
      stepCell(mode, "saved"),
    ]),
  },
  {
    title: "Answers",
    hint: "Every word answered in games and cards. Hard means known only with a hint or with effort.",
    columns: ["Mode", "Answers", "Mistakes", "Hard", "People"],
    rows: (data.value?.answers ?? []).map((row) => [
      WHERE[row.sessionType] ?? row.sessionType,
      row.answers,
      `${row.mistakes} (${percent(row.mistakes, row.answers)})`,
      `${row.hard} (${percent(row.hard, row.answers)})`,
      row.users,
    ]),
  },
  {
    title: "Most missed words",
    hint: "Ready-made words are named in English, with the language they were asked in.",
    columns: ["Word", "Mistakes", "Answers", "People", "Answered instead"],
    rows: (data.value?.missedWords ?? []).map((row) => [
      `${row.word} · ${row.lang ?? "—"}${row.readyMade ? " · ready-made" : ""}`,
      `${row.mistakes} (${percent(row.mistakes, row.answers)})`,
      row.answers,
      row.users,
      row.given ?? "—",
    ]),
  },
  {
    title: "Mistakes in writing and speech",
    hint: "Found by the grammar check, talks and lessons.",
    columns: ["Kind", "Mistakes", "People"],
    rows: (data.value?.mistakeKinds ?? []).map((row) => [`${row.category} · ${row.source}`, row.count, row.users]),
  },
]);

async function load(next = days.value): Promise<void> {
  days.value = next;
  loading.value = true;
  error.value = "";
  try {
    data.value = await practiceStats.get(next);
  } catch (err) {
    error.value = err instanceof Error ? err.message : "Failed to load";
  } finally {
    loading.value = false;
  }
}

onMounted(() => load());
</script>
