<template>
  <div class="mt-6">
    <AlertMessage v-if="error" role="alert" class="mb-4">{{ error }}</AlertMessage>
    <p v-if="!list && !error" class="text-sm text-gray-500">Loading...</p>

    <template v-if="list">
      <label class="relative mb-4 block max-w-md">
        <span class="sr-only">Find a feature</span>
        <Search class="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-gray-500" aria-hidden="true" />
        <input
          v-model="query"
          type="search"
          placeholder="Find a feature"
          class="w-full rounded-md border border-gray-300 bg-white py-2 pl-9 pr-3 text-base shadow-sm placeholder:text-gray-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 sm:text-sm"
        />
      </label>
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
      <details class="mt-3 max-w-3xl text-sm text-gray-600">
        <summary class="w-fit cursor-pointer rounded font-medium text-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
          How to read this
        </summary>
        <ul class="mt-2 list-disc space-y-1 pl-5">
          <li>✓ is in the plan without a number of its own, — is not in it.</li>
          <li>"Shared" numbers come from one pool of credits a day: using one of these features leaves less for the others.</li>
          <li>"Always on" is the base everybody has. What is off is off for everybody, admins too.</li>
          <li>"Change" moves a feature to another plan or role and sets its numbers. Prices are on <a href="/rate-limits" class="font-medium text-indigo-700 hover:underline">Plans and limits</a>.</li>
          <li>Testers and admins have everything the plans have. To try something out alone, move it to "Admins only".</li>
        </ul>
      </details>

      <p v-if="categories.length === 0" class="mt-8 text-sm text-gray-600" role="status">
        Nothing found. <button type="button" class="font-medium text-indigo-700 hover:underline" @click="showAll">Show all features</button>
      </p>

      <section v-for="category in categories" :key="category.name" class="mt-8">
        <h2 class="text-lg font-semibold text-gray-900">{{ category.name }}</h2>
        <div v-for="section in category.sections" :key="section.name" class="mt-3 overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
          <table class="phone-cards phone-numbers w-full table-fixed text-sm [--phone-columns:6] lg:min-w-[44rem]">
            <caption class="border-b border-gray-200 bg-gray-50 px-4 py-2 text-left font-semibold text-gray-700">{{ section.name }}</caption>
            <thead>
              <tr class="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-600">
                <th scope="col" class="w-[40%] px-4 py-2 font-medium">Feature</th>
                <th scope="col" class="w-28 px-4 py-2 font-medium">State</th>
                <th scope="col" class="px-4 py-2 font-medium">Starts with</th>
                <th v-for="plan in list.plans" :key="plan.name" scope="col" class="px-4 py-2 font-medium">{{ plan.label }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in section.rows"
                :id="featureAnchor(row.item.name)"
                :key="row.item.name"
                tabindex="-1"
                class="scroll-mt-24 border-b border-gray-100 align-top last:border-0 focus:outline-none"
                :class="pointed === featureAnchor(row.item.name) && 'bg-indigo-50'"
              >
                <th scope="row" data-card="title" class="px-4 py-3 text-left font-normal" :class="row.part && 'pl-10'">
                  <span class="block font-medium text-gray-900">{{ row.item.name }}</span>
                  <span class="block text-sm text-gray-600">{{ row.item.about }}</span>
                  <ul v-if="row.item.modes.length" class="mt-1.5 flex flex-wrap gap-1" :aria-label="`${row.item.name}: modes`">
                    <li v-for="mode in row.item.modes" :key="mode" class="rounded bg-gray-100 px-1.5 py-0.5 text-xs text-gray-700">{{ mode }}</li>
                  </ul>
                </th>
                <td data-label="State" class="max-lg:col-span-3 px-4 py-3">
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
                <td data-label="Starts with" class="max-lg:col-span-3 px-4 py-3">
                  <span class="inline-block rounded-full px-2 py-0.5 text-xs font-medium" :class="badge(row.item.group.label)">{{ row.item.group.label }}</span>
                  <button
                    v-if="row.item.movable || row.item.limits"
                    type="button"
                    class="ml-3 min-h-8 rounded lg:ml-0 lg:mt-1 lg:block text-sm font-medium text-indigo-600 hover:text-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    :aria-label="`Change ${row.item.name}`"
                    @click="editing = row.item"
                  >
                    Change
                  </button>
                </td>
                <td v-for="plan in list.plans" :key="plan.name" :data-label="plan.label" class="px-4 py-3 max-lg:col-span-2" :class="row.item.on && row.item.plans[plan.name] ? 'text-gray-900' : 'text-gray-500'">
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
import { Search } from "lucide-vue-next";
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { type FeatureListItem, type FeatureListResponse, featureList } from "../lib/api";
import { answerText, EVERYTHING, groupsOf, offWarning, sectionsOf } from "../lib/feature-list";
import { featureAnchor } from "../lib/search";
import ConfirmDialog from "./ConfirmDialog.vue";
import FeatureChangeModal from "./FeatureChangeModal.vue";
import AlertMessage from "./ui/AlertMessage.vue";

const list = ref<FeatureListResponse | null>(null);
const error = ref("");
const shown = ref(EVERYTHING);
const query = ref("");
/** The row the address points at, coming from the search. */
const pointed = ref("");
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
const categories = computed(() => (list.value ? sectionsOf(list.value, shown.value, query.value) : []));

const PLAN_BADGES = ["bg-gray-100 text-gray-800", "bg-blue-100 text-blue-800", "bg-indigo-100 text-indigo-800"];
function badge(group: string): string {
  const plan = list.value?.plans.findIndex(({ label }) => label === group) ?? -1;
  return plan < 0 ? "bg-amber-100 text-amber-900" : (PLAN_BADGES[Math.min(plan, PLAN_BADGES.length - 1)] ?? "");
}

function showAll(): void {
  shown.value = EVERYTHING;
  query.value = "";
}

async function openFromAddress(): Promise<void> {
  pointed.value = decodeURIComponent(location.hash.slice(1));
  if (!pointed.value) return;
  // A filter could be hiding the row.
  showAll();
  await nextTick();
  const row = document.getElementById(pointed.value);
  row?.scrollIntoView({ block: "center" });
  row?.focus({ preventScroll: true });
}

onMounted(async () => {
  window.addEventListener("hashchange", openFromAddress);
  try {
    list.value = await featureList.get();
  } catch (err) {
    error.value = err instanceof Error ? err.message : "The list did not load";
    return;
  }
  await openFromAddress();
});
onBeforeUnmount(() => window.removeEventListener("hashchange", openFromAddress));
</script>
