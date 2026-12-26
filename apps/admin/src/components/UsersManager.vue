<template>
  <div class="mt-6">
    <div class="mb-4 flex flex-wrap items-center gap-3">
      <input
        v-model="search"
        type="text"
        aria-label="Search users"
        placeholder="Username, user ID or Telegram ID"
        class="w-full max-w-md rounded-md border border-gray-300 px-3 py-2 text-sm shadow-sm transition-colors placeholder:text-gray-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
      />
      <SegmentedControl v-model="roleFilter" label="Show role" :options="roleFilters" />
    </div>

    <details class="mb-4 text-sm text-gray-600">
      <summary class="w-fit cursor-pointer rounded font-medium text-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">What the roles give</summary>
      <dl class="mt-1 space-y-1">
        <div v-for="role in ROLES" :key="role.value">
          <dt class="inline font-medium text-gray-700">{{ role.label }}:</dt>
          <dd class="ml-1 inline">{{ role.about }}</dd>
        </div>
        <div>
          <dt class="inline font-medium text-gray-700">Free extension:</dt>
          <dd class="ml-1 inline">
            The browser extension free up to a number of words a day, word origins and audio included. One click gives {{ EXTENSION_DEFAULT_DAILY }} a day; "Access" sets another number or an end date. Everything else stays as in the plan.
          </dd>
        </div>
      </dl>
    </details>

    <AlertMessage v-if="error" class="mb-4">{{ error }}</AlertMessage>
    <p v-if="loading && list.length === 0" class="text-sm text-gray-400">Loading...</p>
    <p v-else-if="!error && list.length === 0" class="text-sm text-gray-400">No users found</p>
    <div v-else-if="list.length > 0" class="overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm">
      <table class="phone-cards divide-y divide-gray-200 lg:min-w-full">
        <thead class="bg-gray-50">
          <tr>
            <th class="px-4 py-3 text-left text-xs font-semibold tracking-wide text-gray-600 uppercase">User</th>
            <th class="px-4 py-3 text-left text-xs font-semibold tracking-wide text-gray-600 uppercase">Role</th>
            <th class="px-4 py-3 text-left text-xs font-semibold tracking-wide text-gray-600 uppercase">Free extension</th>
            <th class="px-4 py-3 text-left text-xs font-semibold tracking-wide text-gray-600 uppercase">Plan</th>
            <th class="px-4 py-3 text-left text-xs font-semibold tracking-wide text-gray-600 uppercase">Languages</th>
            <th class="px-4 py-3 text-left text-xs font-semibold tracking-wide text-gray-600 uppercase">Joined</th>
            <th class="px-4 py-3 text-right text-xs font-semibold tracking-wide text-gray-600 uppercase">Actions</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-gray-100">
          <tr v-for="user in list" :key="user.id" class="transition-colors hover:bg-gray-50">
            <td data-card="title" class="px-4 py-3 text-sm">
              <span class="block max-w-48 break-words font-medium text-gray-900">{{ userLabel(user) }}</span>
              <span class="block text-xs text-gray-500">{{ user.telegramId ? `Telegram ${user.telegramId}` : "No Telegram" }}</span>
            </td>
            <td data-card="wide" class="whitespace-nowrap px-4 py-3 text-sm">
              <SegmentedControl
                :label="`Role of ${userLabel(user)}`"
                :model-value="user.audienceGroup"
                :options="ROLES"
                :disabled="busyId === user.id"
                @update:model-value="changeRole(user, $event)"
              />
            </td>
            <td data-label="Free extension" class="whitespace-nowrap px-4 py-3 text-sm">
              <span v-if="hasRoleAccess(user)" class="text-gray-500">By role</span>
              <button
                v-else
                type="button"
                :aria-pressed="user.grants.some(opensExtension)"
                :aria-label="`Free extension for ${userLabel(user)}: ${extensionState(user)}`"
                :disabled="busyId === user.id"
                class="rounded-md border px-3 py-1 text-sm font-medium shadow-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-wait disabled:opacity-60"
                :class="user.grants.some(opensExtension) ? 'border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-800' : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'"
                @click="toggleExtension(user)"
              >
                {{ extensionState(user) }}
              </button>
            </td>
            <td data-label="Plan" class="whitespace-nowrap px-4 py-3 text-sm">
              <span
                class="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize"
                :class="planClass(user.subscriptionPlan)"
              >
                {{ user.subscriptionPlan }}
              </span>
              <span v-if="planEnd(user)" class="mt-1 block text-xs text-gray-500">Given until {{ planEnd(user) }}</span>
              <span v-if="otherAccess(user)" class="mt-1 block max-w-40 whitespace-normal text-xs text-gray-500">+ {{ otherAccess(user) }}</span>
            </td>
            <td data-label="Languages" class="whitespace-nowrap px-4 py-3 text-sm text-gray-700">{{ languageLabel(user) }}</td>
            <td data-label="Joined" class="whitespace-nowrap px-4 py-3 text-sm text-gray-500">
              {{ new Date(user.createdAt).toLocaleDateString() }}
            </td>
            <td data-card="actions" class="whitespace-nowrap px-4 py-3 text-right">
              <a
                :href="`/notifications?userId=${user.id}`"
                class="mr-2 text-sm font-medium text-indigo-600 transition-colors hover:text-indigo-700"
              >
                Notifications
              </a>
              <AppButton variant="link" class="mr-2" @click="accessUser = user">
                Access
              </AppButton>
              <AppButton variant="link" @click="openPlan(user)">
                Plan
              </AppButton>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <span class="text-sm text-gray-500">{{ total }} user{{ total !== 1 ? "s" : "" }}</span>
      <div v-if="totalPages > 1" class="flex flex-wrap items-center gap-2">
        <button
          :disabled="currentPage === 1"
          class="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 shadow-sm transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
          @click="currentPage--"
        >
          Previous
        </button>
        <span class="flex items-center text-sm text-gray-700">Page {{ currentPage }} of {{ totalPages }}</span>
        <button
          :disabled="currentPage === totalPages"
          class="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 shadow-sm transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
          @click="currentPage++"
        >
          Next
        </button>
      </div>
    </div>

    <AppModal v-if="planUser" size="sm" @close="closePlan">
        <h2 class="text-lg font-semibold text-gray-900">Change Plan</h2>
        <p class="mt-1 text-sm text-gray-500">
          Change plan for <span class="font-medium text-gray-700">{{ userLabel(planUser) }}</span>
        </p>
        <form class="mt-4 space-y-4" @submit.prevent="savePlan">
          <SelectField id="plan-select" v-model="selectedPlan" label="Plan" name="plan" :options="planOptions" />
          <AlertMessage v-if="planError">{{ planError }}</AlertMessage>
          <div class="flex justify-end gap-3">
            <AppButton variant="secondary" @click="closePlan">
              Cancel
            </AppButton>
            <AppButton type="submit">
              Update Plan
            </AppButton>
          </div>
        </form>
    </AppModal>

    <UserAccessModal v-if="accessUser" :user-id="accessUser.id" :user-label="userLabel(accessUser)" @close="closeAccess" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { EXTENSION_FEATURE, featureList, limitsFor, ROLES } from "../lib/access";
import { type FeatureGrant, featureGrants, type PlanLimitConfig, rateLimits, type User, users } from "../lib/api";
import { type AudienceGroup, EXTENSION_DEFAULT_DAILY, subscriptionPlanSchema, zodErrorMessage } from "@polyglot/admin-contracts";
import AlertMessage from "./ui/AlertMessage.vue";
import AppButton from "./ui/AppButton.vue";
import AppModal from "./ui/AppModal.vue";
import SegmentedControl from "./ui/SegmentedControl.vue";
import SelectField from "./ui/SelectField.vue";
import UserAccessModal from "./UserAccessModal.vue";

const list = ref<User[]>([]);
const total = ref(0);
const currentPage = ref(1);
const search = ref("");
const loading = ref(false);
const error = ref("");
const planUser = ref<User | null>(null);
const accessUser = ref<User | null>(null);
const selectedPlan = ref("");
const planError = ref("");
const plans = ref<PlanLimitConfig[]>([]);
const busyId = ref<number | null>(null);
let searchTimer: ReturnType<typeof setTimeout> | undefined;

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / 20)));
const planOptions = computed(() =>
  plans.value.filter((plan) => plan.isActive).map((plan) => ({ value: plan.name, label: plan.label })),
);
const roleFilter = ref<AudienceGroup | "">("");
const roleFilters: readonly { value: AudienceGroup | ""; label: string }[] = [{ value: "", label: "All" }, ...ROLES];

async function loadUsers(): Promise<void> {
  loading.value = true;
  error.value = "";
  try {
    const data = await users.list(currentPage.value, 20, search.value.trim(), roleFilter.value);
    list.value = data.users;
    total.value = data.total;
  } catch {
    error.value = "Failed to load users";
  } finally {
    loading.value = false;
  }
}

async function loadPlans(): Promise<void> {
  try {
    plans.value = await rateLimits.list();
  } catch {
    planError.value = "Failed to load plans";
  }
}

function userLabel(user: User): string {
  return user.username || `User #${user.id}`;
}

function languageLabel(user: User): string {
  const langs = [user.nativeLang, ...(user.learningLangs || [])].filter(Boolean);
  return langs.length > 0 ? langs.join(" -> ") : "-";
}

function planClass(plan: string): string {
  if (plan === "pro") return "bg-indigo-100 text-indigo-800";
  if (plan === "unlimited") return "bg-amber-100 text-amber-800";
  if (plan === "plus") return "bg-emerald-100 text-emerald-800";
  return "bg-gray-100 text-gray-800";
}

function openPlan(user: User): void {
  planUser.value = user;
  selectedPlan.value = user.subscriptionPlan;
  planError.value = "";
}

function closePlan(): void {
  planUser.value = null;
  planError.value = "";
}

async function savePlan(): Promise<void> {
  if (!planUser.value) return;
  const parsed = subscriptionPlanSchema.safeParse(selectedPlan.value);
  if (!parsed.success) {
    planError.value = zodErrorMessage(parsed.error);
    return;
  }
  try {
    await users.changePlan(planUser.value.id, parsed.data);
    closePlan();
    await loadUsers();
  } catch (err) {
    planError.value = err instanceof Error ? err.message : "Failed to update plan";
  }
}

/** One quick change of a row: its buttons wait, and a refusal is said out loud. */
async function change(user: User, action: () => Promise<void>): Promise<void> {
  busyId.value = user.id;
  error.value = "";
  try {
    await action();
  } catch (err) {
    error.value = `${userLabel(user)}: ${err instanceof Error ? err.message : "the change was not saved"}`;
  } finally {
    busyId.value = null;
  }
}

function changeRole(user: User, role: AudienceGroup): void {
  void change(user, async () => {
    await users.changeAudienceGroup(user.id, role);
    user.audienceGroup = role;
  });
}

const opensExtension = (grant: FeatureGrant) => grant.features.includes(EXTENSION_FEATURE);
/** The largest number counts, as on the server. */
function extensionState(user: User): string {
  const open = user.grants.filter(opensExtension);
  if (open.length === 0) return "Off";
  return `${Math.max(...open.map((grant) => grant.limits?.[EXTENSION_FEATURE]?.count ?? EXTENSION_DEFAULT_DAILY))} a day`;
}

const hasRoleAccess = (user: User) => user.audienceGroup !== "product";

function toggleExtension(user: User): void {
  const open = user.grants.filter(opensExtension);
  // Closing a grant closes all of it, so one that opens more than the extension is ended knowingly, in the window.
  if (open.some((grant) => grant.features.length > 1)) {
    accessUser.value = user;
    return;
  }
  void change(user, async () => {
    if (open.length === 0) await featureGrants.create(user.id, {
      plan: null,
      features: [EXTENSION_FEATURE],
      limits: limitsFor([EXTENSION_FEATURE], EXTENSION_DEFAULT_DAILY),
      days: null,
    });
    for (const grant of open) await featureGrants.end(user.id, grant.id);
    user.grants = await featureGrants.list(user.id);
  });
}

function planEnd(user: User): string | null {
  const end = user.grants.find((grant) => grant.plan)?.expiresAt;
  return end ? new Date(end).toLocaleDateString() : null;
}

function otherAccess(user: User): string {
  const features = user.grants.flatMap((grant) => grant.features).filter((feature) => feature !== EXTENSION_FEATURE);
  return featureList([...new Set(features)]);
}

function closeAccess(): void {
  accessUser.value = null;
  void loadUsers();
}

watch(currentPage, () => {
  void loadUsers();
});

watch(roleFilter, () => {
  // On another page the watcher above loads; on the first there is nothing for it to notice.
  if (currentPage.value === 1) void loadUsers();
  else currentPage.value = 1;
});

watch(search, () => {
  if (searchTimer) clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    currentPage.value = 1;
    void loadUsers();
  }, 300);
});

onMounted(() => {
  void loadUsers();
  void loadPlans();
});
</script>
