<template>
  <BottomSheet :open="feature !== null" @close="emit('close')">
    <template #title>
      <span v-if="shown" class="flex items-center gap-3">
        <span class="grid size-11 shrink-0 place-items-center rounded-full bg-primary-soft text-primary-soft-fg">
          <component :is="PLAN_ROWS[shown].icon" class="size-5" aria-hidden="true" />
        </span>
        <span class="min-w-0">{{ t(PLAN_ROWS[shown].label) }}</span>
      </span>
    </template>

    <p v-if="failed" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
    <!-- As tall as the table that replaces it, so the sheet does not grow under the finger. -->
    <div v-else-if="!info" class="grid min-h-96 place-items-center"><MonsterLoader :label="t('web.common.loading')" /></div>
    <template v-else>
      <p v-if="sellers" class="text-base">{{ t("web.paid.includedIn", { plans: sellers }) }}</p>
      <p v-if="current" class="mt-1 text-base">
        <!-- The same tint as the column under it, so the two read as one. -->
        <span class="inline-block rounded-lg bg-surface-muted px-2 py-0.5">{{ t("web.plan.current", { plan: current }) }}</span>
      </p>
      <table class="mt-4 w-full table-fixed border-separate border-spacing-0 text-left">
        <thead>
          <tr>
            <td />
            <!-- Name over price and nothing else; the learner's own plan is the tinted column. "Your plan" in words here broke into two lines and pushed the names out of line. -->
            <th v-for="plan in info.plans" :key="plan.name" scope="col" :class="[COLUMN, 'pb-2 pt-2 align-bottom', plan.current && 'rounded-t-2xl bg-surface-muted']">
              <span class="block break-words text-base font-semibold">{{ plan.label }}</span>
              <span class="block whitespace-nowrap text-sm font-normal text-ink-muted">{{ formatPlanPrice(plan.priceUsdCents ?? 0) }}</span>
              <span v-if="plan.current" class="sr-only">{{ t("web.plan.yourPlan") }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(id, index) in rows" :key="id" :class="id === shown ? 'bg-primary-soft text-primary-soft-fg' : ''" :aria-current="id === shown || undefined">
            <th scope="row" :class="[CELL, 'rounded-l-2xl pl-3 text-base', id === shown ? 'font-semibold' : 'font-normal']">
              <PaidFeatureName :icon="PLAN_ROWS[id].icon" :short="PLAN_ROWS[id].short" :about="PLAN_ROWS[id].about" />
            </th>
            <td
              v-for="{ plan, gives } in cells(id)"
              :key="plan.name"
              :class="[COLUMN, CELL, 'text-base last:rounded-r-2xl', plan.current && id !== shown && 'bg-surface-muted', plan.current && index === rows.length - 1 && 'rounded-b-2xl']"
            >
              <template v-if="typeof gives === 'number' && gives > 0">{{ gives }}</template>
              <template v-else>
                <component :is="gives === null ? InfinityIcon : gives ? Check : Minus" :class="['mx-auto size-5', id !== shown && (gives || gives === null ? 'text-primary' : 'text-ink-muted')]" aria-hidden="true" />
                <span class="sr-only">{{ t(gives === null ? "web.paid.unlimited" : gives ? "web.paid.yes" : "web.paid.no") }}</span>
              </template>
            </td>
          </tr>
        </tbody>
      </table>
    </template>

    <template #footer>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <button type="button" class="btn-secondary" @click="emit('close')">{{ t("web.dictionary.close") }}</button>
        <a href="/plan/" class="btn-primary">{{ t("web.limit.seePlans") }}</a>
      </div>
    </template>
  </BottomSheet>
</template>

<script setup lang="ts">
import { type PlanRowId } from "../lib/plan-rows";
import { formatPlanPrice } from "@polyglot/core/plan-price";
import { Check, Infinity as InfinityIcon, Minus } from "lucide-vue-next";
import { computed, ref, watch } from "vue";
import { api } from "../platform/api";
import { t } from "../vue/i18n";
import { isCounted, openedMeanwhile, PLAN_ROWS, planGives, planRows } from "../vue/paid-features";
import { toast } from "../vue/toast";
import type { PlanInfo } from "../lib/types";
import BottomSheet from "./BottomSheet.vue";
import MonsterLoader from "./MonsterLoader.vue";
import PaidFeatureName from "./PaidFeatureName.vue";

/** The id a locked feature gave is all this needs: its name, icon and plans are looked up by it. */
const props = defineProps<{ feature: PlanRowId | null }>();
const emit = defineEmits<{ close: [] }>();

const COLUMN = "w-[3.25rem] px-0.5 max-[359px]:w-11 max-[359px]:px-0 text-center sm:w-24";
const CELL = "py-1 align-middle";

// Kept after closing: the sheet must not empty while it slides away.
const shown = ref<PlanRowId | null>(null);
const info = ref<PlanInfo | null>(null);
const failed = ref(false);

// What was pressed comes first, where the eye lands; the rest keep the plans' own order.
const rows = computed(() => (shown.value === null ? [] : [...new Set([shown.value, ...planRows(info.value?.plans ?? [])])]).sort((a, b) => Number(b === shown.value) - Number(a === shown.value)));
const cells = (id: PlanRowId) => (info.value?.plans ?? []).map((plan) => ({ plan, gives: planGives(plan, id) }));
const current = computed(() => info.value?.plans.find((plan) => plan.current)?.label);
const sellers = computed(() => {
  const id = shown.value;
  return (info.value?.plans ?? []).flatMap((plan) => (id && !isCounted(id) && planGives(plan, id) ? [plan.label] : [])).join(", ");
});

watch(
  () => props.feature,
  async (feature) => {
    if (!feature) return;
    shown.value = feature;
    failed.value = false;
    try {
      const plan = await api.plan();
      if (await openedMeanwhile(feature, plan)) {
        toast(t("web.paid.nowOpen"));
        emit("close");
      } else info.value = plan;
    } catch {
      failed.value = true;
    }
  },
);
</script>
