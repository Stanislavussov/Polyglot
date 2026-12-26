<template>
  <!-- The statement of a withdrawal (Civil Code § 1830a): who, which contract, where to confirm, and one confirming button. -->
  <BottomSheet :open="open" @close="emit('close')" @close-auto-focus="(event) => emit('closeAutoFocus', event)">
    <template #title>{{ t("web.plan.withdraw.button") }}</template>
    <form id="withdrawal-form" class="space-y-6" @submit.prevent="confirm">
      <p class="rounded-2xl bg-surface-muted px-4 py-3 text-base">{{ statement }}</p>
      <div class="space-y-2 text-base">
        <p>{{ t("web.plan.withdraw.intro", { price: formatPlanPrice(offer.amountMinor) }) }}</p>
        <p class="text-ink-muted">{{ t("web.plan.withdraw.after") }}</p>
      </div>
      <div>
        <label class="mb-2 block text-sm font-medium" for="withdrawal-name">{{ t("web.plan.withdraw.name") }}</label>
        <input id="withdrawal-name" v-model="name" class="field" type="text" autocomplete="name" maxlength="200" required />
      </div>
      <div>
        <label class="mb-2 block text-sm font-medium" for="withdrawal-email">{{ t("web.plan.withdraw.email") }}</label>
        <input id="withdrawal-email" v-model="email" class="field" type="email" autocomplete="email" maxlength="254" required />
      </div>
    </form>
    <template #footer>
      <p v-if="failed" role="alert" class="mb-3 rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
      <div class="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button type="submit" form="withdrawal-form" class="btn-danger" :aria-busy="sending">{{ t("web.plan.withdraw.confirm") }}</button>
        <button type="button" class="btn-secondary" @click="emit('close')">{{ t("web.plan.withdraw.keep") }}</button>
      </div>
    </template>
  </BottomSheet>
</template>

<script setup lang="ts">
import { formatPlanPrice } from "@polyglot/core/plan-price";
import { computed, ref } from "vue";
import { api } from "../lib/api";
import { t } from "../lib/i18n";
import { longDate } from "../lib/long-date";
import type { WithdrawalOffer } from "../lib/types";
import BottomSheet from "./BottomSheet.vue";

const props = defineProps<{ open: boolean; offer: WithdrawalOffer }>();
const emit = defineEmits<{ close: []; withdrawn: [email: string]; closeAutoFocus: [event: Event] }>();

const name = ref("");
const email = ref(props.offer.email ?? "");
const sending = ref(false);
const failed = ref(false);

const statement = computed(() =>
  t("web.plan.withdraw.statement", {
    plan: props.offer.planLabel,
    order: props.offer.order,
    date: longDate(props.offer.paidAt),
    price: formatPlanPrice(props.offer.amountMinor),
  }),
);

async function confirm(): Promise<void> {
  if (sending.value) return;
  sending.value = true;
  failed.value = false;
  try {
    await api.withdraw(props.offer.paymentId, name.value.trim(), email.value.trim());
    emit("withdrawn", email.value.trim());
  } catch {
    failed.value = true;
  } finally {
    sending.value = false;
  }
}
</script>
