<template>
  <!-- Folded on a phone, where it would stand between the owner and the list of users. -->
  <details ref="panel" class="mt-6 rounded-lg border border-gray-200 bg-white px-4 shadow-sm lg:py-2">
    <summary class="cursor-pointer rounded text-lg font-semibold text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
      <h2 class="inline">Test users<template v-if="items.length > 0"> ({{ items.length }})</template></h2>
    </summary>
    <div class="pb-4">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div class="max-w-2xl">
          <p class="mt-1 text-sm text-gray-500">
            An empty account to walk the site as a newcomer. Its link comes in Telegram and stands here; it works once, for an hour, on any device. A chosen plan is there from the first page and stays, without the trial week. Test users are deleted within two days.
          </p>
        </div>
        <div class="flex flex-wrap items-end gap-3">
          <SelectField
            v-if="owners.length > 1"
            id="test-account-owner"
            v-model="ownerId"
            label="Send the link to"
            :options="ownerOptions"
          />
          <SelectField id="test-account-plan" v-model="plan" label="Plan" :options="planOptions" />
          <AppButton :disabled="busy || !ownerId" @click="run(() => testAccounts.create(Number(ownerId), plan || undefined))">Create test user</AppButton>
        </div>
      </div>

      <AlertMessage v-if="error" role="alert" class="mt-4">{{ error }}</AlertMessage>
      <AlertMessage v-else-if="loaded && owners.length === 0" tone="info" class="mt-4">
        A test user belongs to an admin of the site. Give your own account the Admin role in the list below, then reload the page.
      </AlertMessage>
      <AlertMessage v-else-if="owner && !owner.hasTelegram" tone="info" class="mt-4">
        {{ nameOf(owner) }} has no Telegram, so the link will only be here.
      </AlertMessage>

      <ul v-if="items.length > 0" class="mt-4 divide-y divide-gray-100 border-t border-gray-100">
        <li v-for="item in items" :key="item.id" class="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 text-sm">
          <span class="min-w-48 flex-1">
            <span class="block font-medium text-gray-900">Test user {{ item.id }}</span>
            <span class="block text-xs text-gray-500">
              {{ new Date(item.createdAt).toLocaleString() }}, {{ item.plan }}, {{ item.onboarded ? "onboarded" : "not onboarded" }}, {{ nameOf(item.owner) }}
            </span>
          </span>
          <span v-if="item.link" class="text-xs text-gray-500">Link until {{ timeOf(item.link.expiresAt) }}</span>
          <AppButton v-if="item.link" variant="link" :aria-label="`Copy the link of test user ${item.id}`" @click="copy(item.link.url)">
            {{ copied === item.link.url ? "Copied" : "Copy link" }}
          </AppButton>
          <AppButton variant="link" :disabled="busy" :aria-label="`New link for test user ${item.id}`" @click="run(() => testAccounts.newLink(item.id))">
            New link
          </AppButton>
          <AppButton
            variant="link"
            class="text-red-600 hover:text-red-800"
            :disabled="busy"
            :aria-label="`Delete test user ${item.id}`"
            @click="run(() => testAccounts.remove(item.id))"
          >
            Delete
          </AppButton>
        </li>
      </ul>
      <AppButton v-if="items.length > 1" variant="secondary" class="mt-3" :disabled="busy" @click="confirming = true">Delete all</AppButton>

      <AppModal v-if="confirming" size="sm" title="Delete all test users?" @close="confirming = false">
        <p class="text-sm text-gray-600">
          {{ items.length }} test users and everything in them, other admins' included. Those with a payment stay.
        </p>
        <div class="mt-6 flex justify-end gap-3">
          <AppButton variant="secondary" @click="confirming = false">Cancel</AppButton>
          <AppButton variant="danger" @click="removeAll">Delete them</AppButton>
        </div>
      </AppModal>
    </div>
  </details>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { type TestAccount, type TestAccountOwner, type TestAccountsOverview, testAccounts } from "../lib/api";
import AlertMessage from "./ui/AlertMessage.vue";
import AppButton from "./ui/AppButton.vue";
import AppModal from "./ui/AppModal.vue";
import SelectField from "./ui/SelectField.vue";

const items = ref<TestAccount[]>([]);
const owners = ref<TestAccountOwner[]>([]);
const ownerId = ref("");
const plans = ref<TestAccountsOverview["plans"]>([]);
const plan = ref("");
const loaded = ref(false);
const busy = ref(false);
const error = ref("");
const copied = ref("");
const confirming = ref(false);

const owner = computed(() => owners.value.find(({ id }) => String(id) === ownerId.value));
const ownerOptions = computed(() => [
  { value: "", label: "Choose an admin" },
  ...owners.value.map((admin) => ({ value: String(admin.id), label: nameOf(admin) })),
]);

const planOptions = computed(() => [
  { value: "", label: "Newcomer: trial week, then Free" },
  ...plans.value.map(({ name, label }) => ({ value: name, label })),
]);

const nameOf = (admin: TestAccountOwner) => admin.username || `User #${admin.id}`;
const timeOf = (date: string) => new Date(date).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

async function run(action: () => Promise<TestAccountsOverview>): Promise<void> {
  busy.value = true;
  error.value = "";
  try {
    const overview = await action();
    items.value = overview.items;
    owners.value = overview.owners;
    plans.value = overview.plans;
    // With several admins the choice is made knowingly: the link would go to the wrong person's chat.
    if (overview.owners.length === 1) ownerId.value = String(overview.owners[0]!.id);
    loaded.value = true;
  } catch (err) {
    error.value = err instanceof Error ? err.message : "Something went wrong";
  } finally {
    busy.value = false;
  }
}

function removeAll(): void {
  confirming.value = false;
  void run(testAccounts.removeAll);
}

async function copy(url: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(url);
    copied.value = url;
  } catch {
    error.value = `Could not copy. The link: ${url}`;
  }
}

const panel = ref<HTMLDetailsElement | null>(null);

onMounted(() => {
  if (panel.value) panel.value.open = matchMedia("(min-width: 1024px)").matches;
});
onMounted(() => run(testAccounts.list));
</script>
