<template>
  <!-- What is paid now and what every next month costs, side by side: a discount must hide nothing. -->
  <div>
    <p class="flex flex-wrap items-baseline gap-x-2">
      <s class="text-xl font-semibold text-ink-muted" aria-hidden="true">{{ full }}</s>
      <span class="text-3xl font-extrabold">{{ formatPlanPrice(offer.firstMonthCents) }}</span>
      <span class="text-sm text-ink-muted">{{ t("web.offer.firstMonth") }}</span>
    </p>
    <p class="mt-1 text-sm">{{ offer.renews ? t("web.offer.then", { price: full }) : t("web.offer.once") }}</p>
    <p v-if="trial" class="mt-1 text-sm text-ink-muted">{{ t("web.offer.trialKept") }}</p>
  </div>
</template>

<script setup lang="ts">
import { formatPlanPrice } from "@polyglot/core/plan-price";
import { computed } from "vue";
import { t } from "../vue/i18n";
import type { WelcomeOffer } from "../lib/types";

const props = defineProps<{ offer: WelcomeOffer; trial: boolean }>();
const full = computed(() => formatPlanPrice(props.offer.fullPriceCents));
</script>
