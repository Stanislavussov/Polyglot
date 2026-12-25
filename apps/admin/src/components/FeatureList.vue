<template>
  <div class="mt-6">
    <AlertMessage v-if="error" role="alert" class="mb-4">{{ error }}</AlertMessage>
    <p v-if="!list && !error" class="text-sm text-gray-500">Loading...</p>

    <template v-if="list">
      <div class="flex flex-wrap gap-2" role="group" aria-label="Show what starts with">
        <button
          v-for="option in groups"
          :key="option.name"
          type="button"
          :aria-pressed="shown === option.name"
          class="rounded-full border px-3 py-1 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          :class="shown === option.name ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'"
          @click="shown = option.name"
        >
          {{ option.name }} ({{ option.count }})
        </button>
      </div>
      <p class="mt-3 max-w-3xl text-sm text-gray-600">
        ✓ is in the plan without a number of its own, — is not in it. "Shared" numbers come from one pool of credits a
        day: using one of these features leaves less for the others. Testers and admins have everything the plans have.
        What is off is off for everybody, admins too; to try something out alone, move it to "Admins only".
      </p>

      <section v-for="category in categories" :key="category.name" class="mt-8">
        <h2 class="text-lg font-semibold text-gray-900">{{ category.name }}</h2>
        <div v-for="section in category.sections" :key="section.name" class="mt-3 overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
          <table class="w-full min-w-[44rem] table-fixed text-sm">
            <caption class="border-b border-gray-200 bg-gray-50 px-4 py-2 text-left font-semibold text-gray-700">{{ section.name }}</caption>
            <thead>
              <tr class="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-600">
                <th scope="col" class="w-[40%] px-4 py-2 font-medium">Feature</th>
                <th scope="col" class="w-24 px-4 py-2 font-medium">State</th>
                <th scope="col" class="px-4 py-2 font-medium">Starts with</th>
                <th v-for="plan in list.plans" :key="plan.name" scope="col" class="px-4 py-2 font-medium">{{ plan.label }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in section.rows" :key="row.item.name" class="border-b border-gray-100 align-top last:border-0">
                <th scope="row" class="px-4 py-3 text-left font-normal" :class="row.part && 'pl-10'">
                  <span class="block font-medium text-gray-900">{{ row.item.name }}</span>
                  <span v-if="row.item.about" class="block text-gray-600">{{ row.item.about }}</span>
                  <ul v-if="row.item.modes.length" class="mt-1.5 flex flex-wrap gap-1" :aria-label="`${row.item.name}: modes`">
                    <li v-for="mode in row.item.modes" :key="mode" class="rounded bg-gray-100 px-1.5 py-0.5 text-xs text-gray-700">{{ mode }}</li>
                  </ul>
                </th>
                <td class="px-4 py-3">
                  <button
                    v-if="row.item.switchable"
                    type="button"
                    role="switch"
                    :aria-checked="row.item.on"
                    :aria-label="row.item.name"
                    :disabled="switching"
                    class="inline-flex min-h-8 items-center gap-2 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-60"
                    @click="row.item.on ? (closing = row.item) : flip(row.item, true)"
                  >
                    <span class="flex h-5 w-9 items-center rounded-full p-0.5 transition-colors" :class="row.item.on ? 'bg-indigo-600' : 'bg-gray-400'" aria-hidden="true">
                      <span class="size-4 rounded-full bg-white transition-transform" :class="row.item.on && 'translate-x-4'"></span>
                    </span>
                    {{ row.item.on ? "On" : "Off" }}
                  </button>
                  <span v-else class="text-gray-600">{{ !row.item.on ? "Off" : row.part ? "On" : "Always on" }}</span>
                </td>
                <td class="px-4 py-3">
                  <span class="inline-block rounded-full px-2 py-0.5 text-xs font-medium" :class="badge(row.item.group.label)">{{ row.item.group.label }}</span>
                  <button
                    v-if="row.item.movable || row.item.limits"
                    type="button"
                    class="mt-1 block min-h-8 rounded text-sm font-medium text-indigo-600 hover:text-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    :aria-label="`Change ${row.item.name}`"
                    @click="editing = row.item"
                  >
                    Change
                  </button>
                </td>
                <td v-for="plan in list.plans" :key="plan.name" class="px-4 py-3" :class="row.item.on && row.item.plans[plan.name] ? 'text-gray-900' : 'text-gray-500'">
                  {{ row.item.on ? answerText(row.item.plans[plan.name] ?? null) : "Off" }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <FeatureChangeModal v-if="editing" :item="editing" :list="list" @close="editing = null" @saved="onSaved" />
      <ConfirmDialog
        :open="closing !== null"
        :title="`Switch off ${closing?.name ?? ''}?`"
        :message="closing ? offWarning(closing) : ''"
        confirm-label="Switch off"
        @cancel="closing = null"
        @confirm="closing && flip(closing, false)"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { type FeatureListItem, type FeatureListResponse, featureList } from "../lib/api";
import { answerText, EVERYTHING, groupsOf, offWarning, sectionsOf } from "../lib/feature-list";
import ConfirmDialog from "./ConfirmDialog.vue";
import FeatureChangeModal from "./FeatureChangeModal.vue";
import AlertMessage from "./ui/AlertMessage.vue";

const list = ref<FeatureListResponse | null>(null);
const error = ref("");
const shown = ref(EVERYTHING);
const editing = ref<FeatureListItem | null>(null);
const closing = ref<FeatureListItem | null>(null);
const switching = ref(false);

async function flip(item: FeatureListItem, on: boolean): Promise<void> {
  closing.value = null;
  if (!item.id) return;
  switching.value = true;
  error.value = "";
  try {
    onSaved(await featureList.change(item.id, { on }));
  } catch (err) {
    error.value = err instanceof Error ? err.message : "It was not saved";
  } finally {
    switching.value = false;
  }
}

function onSaved(next: FeatureListResponse): void {
  list.value = next;
  editing.value = null;
  // The group the filter showed may have just lost its last feature.
  if (!groups.value.some(({ name }) => name === shown.value)) shown.value = EVERYTHING;
}

const groups = computed(() => (list.value ? groupsOf(list.value) : []));
const categories = computed(() => (list.value ? sectionsOf(list.value, shown.value) : []));

const PLAN_BADGES = ["bg-gray-100 text-gray-800", "bg-blue-100 text-blue-800", "bg-indigo-100 text-indigo-800"];
function badge(group: string): string {
  const plan = list.value?.plans.findIndex(({ label }) => label === group) ?? -1;
  return plan < 0 ? "bg-amber-100 text-amber-900" : (PLAN_BADGES[Math.min(plan, PLAN_BADGES.length - 1)] ?? "");
}

onMounted(async () => {
  try {
    list.value = await featureList.get();
  } catch (err) {
    error.value = err instanceof Error ? err.message : "The list did not load";
  }
});
</script>
