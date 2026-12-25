<template>
  <AppModal size="sm" @close="emit('close')">
    <h2 class="text-lg font-semibold text-gray-900">Personal access</h2>
    <p class="mt-1 text-sm text-gray-500">
      Opened for <span class="font-medium text-gray-700">{{ userLabel }}</span> on top of their plan
    </p>

    <ul v-if="grants.length > 0" class="mt-4 divide-y divide-gray-100 rounded-md border border-gray-200">
      <li v-for="grant in grants" :key="grant.id" class="flex items-center justify-between gap-3 px-3 py-2 text-sm">
        <span class="min-w-0 text-gray-700">
          {{ givenList(grant) }}
          <span class="block text-xs text-gray-500">
            {{ grant.expiresAt ? `Until ${new Date(grant.expiresAt).toLocaleDateString()}` : "Forever" }}
            · {{ grant.promoCode ?? "By hand" }}
          </span>
        </span>
        <span class="flex shrink-0 flex-col items-end">
          <AppButton v-if="grant.expiresAt" variant="link" @click="prolong(grant.id)">Add {{ PROLONG_DAYS }} days</AppButton>
          <AppButton variant="link" class="text-red-600 hover:text-red-800" @click="end(grant.id)">Close now</AppButton>
        </span>
      </li>
    </ul>
    <p v-else-if="!loading" class="mt-4 text-sm text-gray-400">Nothing opened personally</p>

    <form class="mt-4 space-y-4" @submit.prevent="open">
      <FeatureChoice v-model="features" v-model:gift="gift" v-model:extension-daily="extensionDaily" />
      <FormField id="grant-days" v-model="days" label="Days" :hint="gift === 'features' ? 'Empty = forever' : 'A plan always has an end'" />
      <AlertMessage v-if="error">{{ error }}</AlertMessage>
      <div class="flex justify-end gap-3">
        <AppButton variant="secondary" @click="emit('close')">Done</AppButton>
        <AppButton type="submit">Open</AppButton>
      </div>
    </form>
  </AppModal>
</template>

<script setup lang="ts">
import { EXTENSION_DEFAULT_DAILY, featureGrantSchema, PROMO_DEFAULT_DAYS, zodErrorMessage } from "@polyglot/admin-contracts";
import { onMounted, ref } from "vue";
import { type Gift, givenList, numberOrNull, termsOf } from "../lib/access";
import { type FeatureGrant, featureGrants } from "../lib/api";
import FeatureChoice from "./FeatureChoice.vue";
import AlertMessage from "./ui/AlertMessage.vue";
import AppButton from "./ui/AppButton.vue";
import AppModal from "./ui/AppModal.vue";
import FormField from "./ui/FormField.vue";

const PROLONG_DAYS = 30;

const props = defineProps<{ userId: number; userLabel: string }>();
const emit = defineEmits<{ close: [] }>();

const grants = ref<FeatureGrant[]>([]);
const loading = ref(true);
const gift = ref<Gift>("features");
const features = ref<string[]>([]);
const extensionDaily = ref<string | number>(String(EXTENSION_DEFAULT_DAILY));
const days = ref<string | number>(String(PROMO_DEFAULT_DAYS));
const error = ref("");

async function run(action: () => Promise<unknown>): Promise<void> {
  error.value = "";
  try {
    await action();
    grants.value = await featureGrants.list(props.userId);
  } catch (err) {
    error.value = err instanceof Error ? err.message : "Something went wrong";
  } finally {
    loading.value = false;
  }
}

function open(): void {
  const parsed = featureGrantSchema.safeParse({
    ...termsOf(gift.value, features.value, extensionDaily.value),
    days: numberOrNull(days.value),
  });
  if (!parsed.success) {
    error.value = zodErrorMessage(parsed.error);
    return;
  }
  void run(async () => {
    await featureGrants.create(props.userId, parsed.data);
    features.value = [];
  });
}

function prolong(grantId: number): void {
  void run(() => featureGrants.prolong(props.userId, grantId, PROLONG_DAYS));
}

function end(grantId: number): void {
  void run(() => featureGrants.end(props.userId, grantId));
}

onMounted(() => run(async () => undefined));
</script>
