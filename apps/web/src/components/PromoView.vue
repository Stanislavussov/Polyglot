<template>
  <section>
    <BackLink href="/plan/" :label="t('web.plan.title')" />
    <h1 class="page-title">{{ t("web.promo.title") }}</h1>

    <div class="card mt-6" aria-live="polite">
      <MonsterLoader v-if="checking" compact :label="t('web.common.loading')" />

      <template v-else-if="answer?.status === 'open'">
        <p class="text-base">
          {{ answer.days === null ? t("web.promo.offerForever") : t("web.promo.offerUntil", { date: longDate(endOf(answer.days)) }) }}
        </p>
        <h2 v-if="answer.plan" class="mt-3 text-xl font-semibold">{{ answer.plan }}</h2>
        <ul class="mt-3 space-y-3">
          <li v-for="feature in answer.features" :key="feature" :class="['flex items-start gap-3', answer.plan ? 'text-base' : 'text-xl font-semibold']">
            <Check class="mt-0.5 size-6 shrink-0 text-primary" aria-hidden="true" />
            <span class="min-w-0">{{ t(`web.plan.feature.${feature}`) }}</span>
          </li>
        </ul>
        <button type="button" class="btn-primary mt-6" :disabled="busy" @click="activate">{{ t("web.promo.activate") }}</button>
      </template>

      <template v-else-if="success">
        <p ref="result" tabindex="-1" class="flex items-start gap-3 text-base outline-none">
          <Gift class="mt-0.5 size-6 shrink-0 text-primary" aria-hidden="true" />
          <span class="min-w-0">{{ success }}</span>
        </p>
        <a href="/translate/" class="btn-primary mt-6">{{ t("web.welcome.start") }}</a>
      </template>

      <form v-else @submit.prevent="check(typed)">
        <label for="promo-code" class="text-base font-medium">{{ t("web.promo.field") }}</label>
        <input
          id="promo-code"
          v-model="typed"
          class="field mt-2 uppercase"
          autocomplete="off"
          autocapitalize="characters"
          spellcheck="false"
          maxlength="100"
          :aria-invalid="refusal !== null"
          :aria-describedby="refusal ? 'promo-refusal' : undefined"
        />
        <p v-if="refusal" id="promo-refusal" role="alert" class="mt-3 text-sm text-danger">{{ refusal }}</p>
        <button type="submit" class="btn-primary mt-4" :disabled="!typed.trim()">{{ t("web.welcome.next") }}</button>
      </form>

      <p v-if="failed" role="alert" class="mt-4 text-sm text-danger">{{ t("web.common.error") }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { Check, Gift } from "lucide-vue-next";
import { computed, nextTick, onMounted, ref } from "vue";
import { api } from "../lib/api";
import { t } from "../lib/i18n";
import { refreshMe } from "../lib/me-store";
import { longDate } from "../lib/long-date";
import { featureNames, promoCodeIn } from "../lib/promo";
import type { PromoAnswer } from "../lib/types";
import BackLink from "./BackLink.vue";
import MonsterLoader from "./MonsterLoader.vue";

const DAY_MS = 24 * 60 * 60 * 1000;
const REFUSALS: Record<string, string> = {
  unknown: "web.promo.unknown",
  expired: "web.promo.expired",
  used_up: "web.promo.usedUp",
};

const typed = ref(promoCodeIn(window.location.pathname + window.location.search) ?? "");
const answer = ref<PromoAnswer | null>(null);
const checking = ref(typed.value !== "");
const busy = ref(false);
const failed = ref(false);
const result = ref<HTMLElement | null>(null);

const refusal = computed(() => {
  if (answer.value?.status === "has_plan") return t("web.promo.hasPlan", { plan: answer.value.plan });
  const key = answer.value && REFUSALS[answer.value.status];
  return key ? t(key) : null;
});

const success = computed(() => {
  const current = answer.value;
  if (current?.status === "included") return t("web.promo.included", { features: current.plan ?? featureNames(current.features) });
  if (current?.status !== "granted" && current?.status !== "already") return null;
  const { expiresAt, status } = current;
  const features = current.plan ?? featureNames(current.features);
  const open = expiresAt
    ? t("web.promo.openUntil", { date: longDate(expiresAt), features })
    : t("web.promo.openForever", { features });
  if (status === "granted") return open;
  const used = t("web.promo.alreadyUsed");
  return expiresAt && Date.parse(expiresAt) <= Date.now() ? used : `${used} ${open}`;
});

const endOf = (days: number) => new Date(Date.now() + days * DAY_MS);

async function ask(request: () => Promise<PromoAnswer>): Promise<void> {
  failed.value = false;
  try {
    answer.value = await request();
  } catch {
    failed.value = true;
  }
}

async function check(code: string): Promise<void> {
  checking.value = true;
  await ask(() => api.checkPromo(code));
  checking.value = false;
}

async function activate(): Promise<void> {
  busy.value = true;
  await ask(() => api.activatePromo(typed.value));
  if (answer.value?.status === "granted") void refreshMe();
  busy.value = false;
  await nextTick();
  result.value?.focus();
}

onMounted(() => {
  if (typed.value) void check(typed.value);
});
</script>
