<template>
  <div class="mt-6">
    <div class="flex flex-wrap items-end gap-4">
      <SegmentedControl v-model="days" label="Period" :options="PERIODS" />
      <SegmentedControl v-model="order" label="Order" :options="ORDERS" />
      <CheckboxField v-model="team" label="Include admins, testers and test accounts" class="pb-2" />
    </div>

    <AlertMessage v-if="error" class="mt-4">{{ error }}</AlertMessage>
    <p v-else-if="!people" class="mt-4 text-sm text-gray-500">Loading...</p>
    <p v-else-if="compared.rows.length === 0" class="mt-4 text-sm text-gray-600">Nobody used anything in this period.</p>

    <section v-else class="mt-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
      <p class="text-sm text-gray-600">
        <span class="text-lg font-semibold text-gray-900">{{ costText(compared.total) }}</span>
        in all, {{ whole(compared.total.aiCalls) }} AI calls. Choose a person to see their limits.
      </p>
      <ul class="mt-4 divide-y divide-gray-100">
        <li v-for="row in shown" :key="row.id" class="py-3">
          <div class="grid gap-x-6 gap-y-2 sm:grid-cols-[14rem_10rem_1fr]">
            <div class="min-w-0">
              <button
                type="button"
                :aria-expanded="row.id === opened"
                class="rounded text-left text-sm font-medium text-indigo-700 [overflow-wrap:anywhere] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                @click="opened = opened === row.id ? null : row.id"
              >
                {{ personName(row.person) }}
              </button>
              <p class="text-xs text-gray-600">{{ about(row) }}</p>
            </div>
            <div>
              <p class="text-sm text-gray-900">
                <span class="font-semibold">{{ costText(row.total) }}</span>
                <template v-if="row.total.costUsd > 0 && row.share !== null"> · {{ percent(row.share) }}</template>
              </p>
              <div class="mt-1 h-2.5 rounded bg-gray-100" aria-hidden="true">
                <div class="h-full rounded" :style="{ width: `${row.bar * 100}%`, backgroundColor: COST_COLOR }" />
              </div>
            </div>
            <p class="text-sm text-gray-700">{{ row.mainly }}</p>
          </div>

          <div v-if="row.id === opened" class="mt-4 space-y-6 rounded-lg bg-gray-50 p-4">
            <div v-if="row.person">
              <h3 class="mb-3 text-sm font-semibold text-gray-900">Limits now</h3>
              <PersonLimits :user-id="row.person.id" />
            </div>
            <div>
              <h3 class="mb-3 text-sm font-semibold text-gray-900">Spent in this period</h3>
              <div class="overflow-x-auto">
                <FeatureStatsTable
                  title="Feature"
                  :columns="PERSON_COLUMNS"
                  :rows="row.features"
                  :name="featureName"
                  :initial-sort="order"
                />
              </div>
            </div>
          </div>
        </li>
      </ul>
      <AppButton v-if="shown.length < compared.rows.length" variant="link" class="mt-3" @click="pages++">
        Show {{ Math.min(PAGE, compared.rows.length - shown.length) }} more of {{ compared.rows.length }}
      </AppButton>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { ROLES } from "../lib/access";
import { type PersonSpending, peopleSpending } from "../lib/api";
import { COST_COLOR, costText, featureName, PERSON_COLUMNS, percent, whole } from "../lib/feature-table";
import { comparePeople, type PeopleOrder, type PersonRow, personName } from "../lib/people-spending";
import FeatureStatsTable from "./FeatureStatsTable.vue";
import PersonLimits from "./PersonLimits.vue";
import AlertMessage from "./ui/AlertMessage.vue";
import AppButton from "./ui/AppButton.vue";
import CheckboxField from "./ui/CheckboxField.vue";
import SegmentedControl from "./ui/SegmentedControl.vue";

const PERIODS = [
  { value: "1", label: "24 hours" },
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
] as const;
const ORDERS: readonly { value: PeopleOrder; label: string }[] = [
  { value: "cost", label: "Most expensive first" },
  { value: "uses", label: "Most active first" },
];
const PAGE = 50;

const days = ref<(typeof PERIODS)[number]["value"]>("7");
const order = ref<PeopleOrder>("cost");
// On by default, unlike on Feature use: the team's calls are paid for like anyone's.
const team = ref(true);
const people = ref<PersonSpending[] | null>(null);
const opened = ref<string | null>(null);
const pages = ref(1);
const error = ref("");

const compared = computed(() => comparePeople(people.value ?? [], order.value));
const shown = computed(() => compared.value.rows.slice(0, pages.value * PAGE));

function about({ person, total }: PersonRow): string {
  const uses = `${whole(total.uses)} ${total.uses === 1 ? "use" : "uses"}`;
  if (!person) return `Kids mode, deleted accounts, our own work · ${uses}`;
  const role = person.audienceGroup === "product" ? [] : ROLES.filter(({ value }) => value === person.audienceGroup);
  return [person.subscriptionPlan, ...role.map(({ label }) => label), uses].join(" · ");
}

/** Answers can come back out of order; only the one to the latest question is shown. */
let asked = 0;

async function load(): Promise<void> {
  const mine = ++asked;
  error.value = "";
  try {
    const found = await peopleSpending.list(days.value, team.value);
    if (mine === asked) people.value = found;
  } catch (err) {
    if (mine === asked) error.value = err instanceof Error ? err.message : "Failed to load";
  }
}

watch([days, team], load);
onMounted(load);
</script>
