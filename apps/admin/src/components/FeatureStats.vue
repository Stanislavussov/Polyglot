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
      <section class="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <h2 class="mb-6 text-lg font-semibold text-gray-900">The whole product</h2>
        <FeatureSlices :slices="overview" :days="Number(days)">
          <div class="grid gap-8 lg:grid-cols-2">
            <div class="space-y-3">
              <SegmentedControl v-model="spending" label="Measure of spending" :options="SPENDING" />
              <FeatureBars title="What it is spent on" :hint="TOP_HINT" :bars="ranking(spending)" :show="showSpending" ranked />
            </div>
            <div class="space-y-3">
              <SegmentedControl v-model="usage" label="Measure of use" :options="USAGE" />
              <FeatureBars title="What people use" :hint="TOP_HINT" :bars="ranking(usage)" ranked />
            </div>
          </div>
        </FeatureSlices>
      </section>

      <section class="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <h2 class="text-lg font-semibold text-gray-900">All features</h2>
        <p class="mb-6 max-w-3xl text-sm text-gray-500">
          Choose a feature to see it on its own. Screens such as the dictionary count once per half an hour on the
          website; games and modes count when they are started. AI calls made before features were recorded, and calls
          outside any feature, are under Not attributed.
        </p>
        <div class="overflow-x-auto">
          <FeatureStatsTable
            title="Feature"
            :columns="FEATURE_COLUMNS"
            :rows="overview.features"
            :name="featureName"
            :selected="selected"
            initial-sort="users"
            selectable
            @select="select"
          />
        </div>
      </section>

      <section
        v-if="selected"
        ref="detailSection"
        tabindex="-1"
        class="rounded-xl border border-gray-200 bg-white p-6 shadow-sm focus:outline-none"
        :aria-label="featureName(selected)"
      >
        <h2 class="mb-6 text-lg font-semibold text-gray-900">{{ featureName(selected) }}</h2>
        <FeatureSlices v-if="detail" :slices="detail" :days="Number(days)" />
        <p v-else class="text-sm text-gray-500">Loading...</p>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { type FeatureStatsOverview, type FeatureStatsQuery, type FeatureStatsSlices, featureStats } from "../lib/api";
import { FEATURE_COLUMNS, featureName, money, topFeatures } from "../lib/feature-table";
import FeatureBars from "./FeatureBars.vue";
import FeatureSlices from "./FeatureSlices.vue";
import FeatureStatsTable from "./FeatureStatsTable.vue";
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
const SPENDING = [
  { value: "cost", label: "Cost" },
  { value: "tokens", label: "Tokens" },
  { value: "aiCalls", label: "AI calls" },
] as const;
const USAGE = [
  { value: "users", label: "People" },
  { value: "uses", label: "Uses" },
] as const;
const TOP = 10;
const TOP_HINT = `The first ${TOP}; the rest are in the table below`;

const days = ref<(typeof PERIODS)[number]["value"]>("30");
const channel = ref("");
const plan = ref("");
const team = ref(false);
const spending = ref<(typeof SPENDING)[number]["value"]>("cost");
const usage = ref<(typeof USAGE)[number]["value"]>("users");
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

const ranking = (column: string) => topFeatures(overview.value?.features ?? [], column, TOP);
const showSpending = (value: number) => (spending.value === "cost" ? money(value) : value.toLocaleString("en-US"));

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
