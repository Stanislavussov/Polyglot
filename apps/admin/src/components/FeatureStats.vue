<template>
  <div class="mt-6 space-y-6">
    <div class="flex flex-wrap items-end gap-4">
      <SegmentedControl v-model="days" label="Period" :options="PERIODS" />
      <SelectField id="feature-channel" v-model="channel" label="Place" :options="CHANNELS" />
      <SelectField id="feature-plan" v-model="plan" label="Plan" :options="PLANS" />
      <CheckboxField v-model="team" label="Include admins, testers and test accounts" class="pb-2" />
    </div>

    <p v-if="error" role="alert" class="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{{ error }}</p>
    <p v-else-if="!overview" class="rounded-xl border border-gray-200 bg-white px-6 py-10 text-center text-sm text-gray-500">
      Loading...
    </p>

    <template v-else>
      <section class="rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
        <h2 class="text-lg font-semibold text-gray-900">In short</h2>
        <p v-if="summary.length === 0" class="mt-2 text-sm text-gray-600">Nothing recorded in this period yet.</p>
        <dl v-else class="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <div v-for="line in summary" :key="line.question">
            <dt class="text-sm text-gray-600">{{ line.question }}</dt>
            <dd class="mt-0.5 text-lg font-semibold text-gray-900">{{ line.answer }}</dd>
            <dd class="text-sm text-gray-600">{{ line.detail }}</dd>
          </div>
        </dl>
      </section>

      <section class="rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
        <h2 class="text-lg font-semibold text-gray-900">How it changes</h2>
        <p class="mb-4 text-sm text-gray-600">Choose a number to see it day by day.</p>
        <FeatureTrend :slices="overview" :days="Number(days)" />
      </section>

      <section class="rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
        <h2 class="text-lg font-semibold text-gray-900">What each feature gives and costs</h2>
        <p class="mb-4 max-w-3xl text-sm text-gray-600">
          A long blue bar with a short orange one is a cheap feature people like; the other way round, an expensive one
          for few. Choose a feature to see it on its own.
        </p>
        <FeatureCompare :features="overview.features" :total="overview.total" :selected="selected" @select="select" />
      </section>

      <section
        v-if="selected"
        ref="detailSection"
        tabindex="-1"
        class="space-y-6 rounded-xl border border-gray-200 bg-white p-4 shadow-sm focus:outline-none sm:p-6"
        :aria-label="featureName(selected)"
      >
        <h2 class="text-lg font-semibold text-gray-900">{{ featureName(selected) }}</h2>
        <template v-if="detail">
          <FeatureTrend :slices="detail" :days="Number(days)" />
          <FeatureTables :slices="detail" />
        </template>
        <p v-else class="text-sm text-gray-600">Loading...</p>
      </section>

      <section class="space-y-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
        <div>
          <h2 class="text-lg font-semibold text-gray-900">All numbers</h2>
          <p class="max-w-3xl text-sm text-gray-600">
            Screens such as the dictionary count once per half an hour on the website; games and modes count when they
            are started. AI calls made before features were recorded, and calls outside any feature, are under Not
            attributed.
          </p>
        </div>
        <details>
          <summary class="cursor-pointer text-sm font-medium text-gray-900">By feature</summary>
          <div class="mt-4 overflow-x-auto">
            <FeatureStatsTable
              title="Feature"
              :columns="FEATURE_COLUMNS"
              :rows="overview.features"
              :name="featureName"
              initial-sort="users"
            />
          </div>
        </details>
        <FeatureTables :slices="overview" />
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { type FeatureStatsOverview, type FeatureStatsQuery, type FeatureStatsSlices, featureStats } from "../lib/api";
import { summarize } from "../lib/feature-summary";
import { FEATURE_COLUMNS, featureName } from "../lib/feature-table";
import FeatureCompare from "./FeatureCompare.vue";
import FeatureStatsTable from "./FeatureStatsTable.vue";
import FeatureTables from "./FeatureTables.vue";
import FeatureTrend from "./FeatureTrend.vue";
import CheckboxField from "./ui/CheckboxField.vue";
import SegmentedControl from "./ui/SegmentedControl.vue";
import SelectField from "./ui/SelectField.vue";

const PERIODS = [
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
] as const;
const CHANNELS = [
  { value: "", label: "Everywhere" },
  { value: "web", label: "Website" },
  { value: "bot", label: "Bot" },
  { value: "extension", label: "Browser extension" },
  { value: "background", label: "In the background" },
];
const PLANS = [
  { value: "", label: "All plans" },
  ...["free", "plus", "pro", "unlimited"].map((value) => ({ value, label: value })),
];

const days = ref<(typeof PERIODS)[number]["value"]>("30");
const channel = ref("");
const plan = ref("");
const team = ref(false);
const overview = ref<FeatureStatsOverview | null>(null);
const selected = ref<string | null>(null);
const detail = ref<FeatureStatsSlices | null>(null);
const detailSection = ref<HTMLElement | null>(null);
const error = ref("");

const query = computed<FeatureStatsQuery>(() => ({
  days: days.value,
  channel: channel.value,
  plan: plan.value,
  team: team.value,
}));

const summary = computed(() => (overview.value ? summarize(overview.value.features, overview.value.total) : []));

/** Answers can come back out of order; only the one to the latest question is shown. */
let asked = 0;

async function load(): Promise<void> {
  const mine = ++asked;
  const feature = selected.value;
  error.value = "";
  try {
    const [whole, one] = await Promise.all([
      featureStats.overview(query.value),
      feature ? featureStats.detail(feature, query.value) : null,
    ]);
    if (mine !== asked) return;
    overview.value = whole;
    detail.value = one;
  } catch (err) {
    if (mine === asked) error.value = err instanceof Error ? err.message : "Failed to load";
  }
}

async function select(feature: string): Promise<void> {
  selected.value = selected.value === feature ? null : feature;
  detail.value = null;
  await load();
  await nextTick();
  detailSection.value?.focus();
}

watch(query, load);
onMounted(load);
</script>
