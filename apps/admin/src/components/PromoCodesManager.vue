<template>
  <div>
    <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">Promo codes</h1>
        <p class="mt-1 text-sm text-gray-500">
          Links that open paid features, or a whole plan, for a while. The days count for each person from their own activation.
        </p>
      </div>
      <AppButton @click="openForm">New code</AppButton>
    </div>

    <div class="mt-6">
      <AlertMessage v-if="error" class="mb-4">{{ error }}</AlertMessage>
      <p v-if="loading" class="text-sm text-gray-400">Loading...</p>
      <p v-else-if="codes.length === 0" class="text-sm text-gray-400">No promo codes yet</p>
      <div v-else class="overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm">
        <table class="min-w-max divide-y divide-gray-200 sm:min-w-full">
          <thead class="bg-gray-50">
            <tr>
              <th
                v-for="head in ['Code', 'Opens', 'Days', 'Activated', 'Valid until', 'Studying 2 weeks after', 'Bought', 'Status']"
                :key="head"
                class="px-3 py-3 text-left text-xs font-semibold tracking-wide text-gray-600 uppercase"
              >
                {{ head }}
              </th>
              <th class="px-3 py-3 text-right text-xs font-semibold tracking-wide text-gray-600 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100">
            <tr v-for="promo in codes" :key="promo.code" class="transition-colors hover:bg-gray-50">
              <td class="whitespace-nowrap px-3 py-3 font-mono text-sm font-medium text-gray-900">{{ promo.code }}</td>
              <td class="px-3 py-3 text-sm text-gray-700">{{ givenList(promo) }}</td>
              <td class="whitespace-nowrap px-3 py-3 text-sm text-gray-700">{{ promo.days ?? "Forever" }}</td>
              <td class="whitespace-nowrap px-3 py-3 text-sm text-gray-700">
                {{ promo.activations }}{{ promo.maxActivations === null ? "" : ` / ${promo.maxActivations}` }}
              </td>
              <td class="whitespace-nowrap px-3 py-3 text-sm text-gray-700">{{ promo.validUntil?.slice(0, 10) ?? "—" }}</td>
              <td class="whitespace-nowrap px-3 py-3 text-sm text-gray-700">
                {{ promo.endedLongAgo === 0 ? "—" : `${promo.stillStudying} of ${promo.endedLongAgo}` }}
              </td>
              <td class="whitespace-nowrap px-3 py-3 text-sm text-gray-700">{{ promo.bought }}</td>
              <td class="whitespace-nowrap px-3 py-3 text-sm">
                <span
                  class="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium"
                  :class="promo.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-800'"
                >
                  {{ promo.isActive ? "On" : "Off" }}
                </span>
              </td>
              <td class="space-x-2 whitespace-nowrap px-3 py-3 text-right text-sm">
                <AppButton v-if="promo.links.web" variant="link" @click="copy(promo.links.web)">
                  {{ copied === promo.links.web ? "Copied" : "Site link" }}
                </AppButton>
                <AppButton variant="link" @click="copy(promo.links.bot)">
                  {{ copied === promo.links.bot ? "Copied" : "Bot link" }}
                </AppButton>
                <AppButton variant="link" class="text-gray-600 hover:text-gray-800" @click="toggle(promo)">
                  {{ promo.isActive ? "Switch off" : "Switch on" }}
                </AppButton>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="mt-3 text-xs text-gray-500">
        Switching a code off stops new activations. People who already used it keep their access until its date.
      </p>
    </div>

    <AppModal v-if="showForm" size="sm" @close="showForm = false">
      <h2 class="text-lg font-semibold text-gray-900">New promo code</h2>
      <form class="mt-4 space-y-4" @submit.prevent="save">
        <FormField id="promo-code" v-model="form.code" label="Code" required hint="Letters A–Z, digits, dashes. It becomes the end of the link." />
        <FeatureChoice v-model="form.features" v-model:gift="form.gift" v-model:extension-daily="form.extensionDaily" />
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField id="promo-days" v-model="form.days" label="Days of access" :hint="form.gift === 'features' ? 'Empty = forever' : 'A plan always has an end'" />
          <FormField id="promo-max" v-model="form.maxActivations" label="Max people" hint="Empty = any number" />
        </div>
        <FormField id="promo-until" v-model="form.validUntil" label="Can be activated until" type="date" hint="Empty = no end" />
        <AlertMessage v-if="formError">{{ formError }}</AlertMessage>
        <div class="flex justify-end gap-3">
          <AppButton variant="secondary" @click="showForm = false">Cancel</AppButton>
          <AppButton type="submit">Create</AppButton>
        </div>
      </form>
    </AppModal>
  </div>
</template>

<script setup lang="ts">
import { EXTENSION_DEFAULT_DAILY, PROMO_DEFAULT_DAYS, promoCodeCreateSchema, zodErrorMessage } from "@polyglot/admin-contracts";
import { onMounted, reactive, ref } from "vue";
import { type Gift, givenList, numberOrNull, termsOf } from "../lib/access";
import { type PromoCode, promoCodes } from "../lib/api";
import FeatureChoice from "./FeatureChoice.vue";
import AlertMessage from "./ui/AlertMessage.vue";
import AppButton from "./ui/AppButton.vue";
import AppModal from "./ui/AppModal.vue";
import FormField from "./ui/FormField.vue";

/** Without 0/O and 1/I: a code is read aloud and typed from a picture. */
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 8;

function randomCode(): string {
  // 32 letters divide 256 evenly, so every letter is equally likely.
  return Array.from(crypto.getRandomValues(new Uint8Array(CODE_LENGTH)), (n) => CODE_ALPHABET[n % 32]).join("");
}

const emptyForm = () => ({
  code: randomCode() as string | number,
  gift: "features" as Gift,
  features: [] as string[],
  extensionDaily: String(EXTENSION_DEFAULT_DAILY) as string | number,
  days: String(PROMO_DEFAULT_DAYS) as string | number,
  maxActivations: "" as string | number,
  validUntil: "" as string | number,
});

const codes = ref<PromoCode[]>([]);
const loading = ref(true);
const error = ref("");
const showForm = ref(false);
const formError = ref("");
const form = reactive(emptyForm());
const copied = ref("");

const messageOf = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong");

async function load(): Promise<void> {
  try {
    codes.value = await promoCodes.list();
  } catch (err) {
    error.value = messageOf(err);
  } finally {
    loading.value = false;
  }
}

function openForm(): void {
  Object.assign(form, emptyForm());
  formError.value = "";
  showForm.value = true;
}

async function save(): Promise<void> {
  const parsed = promoCodeCreateSchema.safeParse({
    code: String(form.code),
    ...termsOf(form.gift, form.features, form.extensionDaily),
    days: numberOrNull(form.days),
    maxActivations: numberOrNull(form.maxActivations),
    validUntil: form.validUntil || null,
  });
  if (!parsed.success) {
    formError.value = zodErrorMessage(parsed.error);
    return;
  }
  try {
    await promoCodes.create(parsed.data);
    showForm.value = false;
    await load();
  } catch (err) {
    formError.value = messageOf(err);
  }
}

async function toggle(promo: PromoCode): Promise<void> {
  error.value = "";
  try {
    await promoCodes.setActive(promo.code, !promo.isActive);
    await load();
  } catch (err) {
    error.value = messageOf(err);
  }
}

async function copy(link: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(link);
    copied.value = link;
  } catch {
    error.value = `Could not copy. The link: ${link}`;
  }
}

onMounted(load);
</script>
