<template>
  <section>
    <header>
      <h1 class="page-title">{{ t("web.plan.title") }}</h1>
      <p class="mt-3 text-base text-ink-muted" aria-live="polite">
        <template v-if="info">
          {{ t("web.plan.currentLine", { plan: info.current.label }) }}<!-- An element of its own: a browser's page translation swaps bare text nodes, and Vue then updates a detached one.
          --><span v-if="info.current.periodEnd">{{ ` · ${t(periodKey(info.current), { date: longDate(info.current.periodEnd) })}` }}</span>
        </template>
        <template v-else>{{ t("web.plan.subtitle") }}</template>
      </p>
    </header>

    <p
      v-if="notice"
      role="status"
      :class="[
        'mt-6 flex items-center gap-3 rounded-2xl px-4 py-3 text-base',
        notice.tone === 'ok' ? 'bg-primary-soft text-primary-soft-fg' : 'bg-danger-soft text-danger',
      ]"
    >
      <CircleCheck v-if="notice.tone === 'ok'" class="size-5 shrink-0" aria-hidden="true" />
      <CircleAlert v-else class="size-5 shrink-0" aria-hidden="true" />
      {{ notice.text }}
    </p>

    <p v-if="failed" role="alert" class="mt-6 rounded-2xl bg-danger-soft px-4 py-3 text-base text-danger">{{ t("web.common.error") }}</p>

    <!-- Placeholders keep the grid's height while loading, so nothing jumps when the plans arrive. -->
    <div v-else class="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      <template v-if="info">
        <article
          v-for="plan in info.plans"
          :key="plan.name"
          :class="[
            'relative flex flex-col rounded-3xl bg-surface p-6',
            plan.current && 'ring-2 ring-primary',
          ]"
        >
          <div class="flex min-h-8 items-center justify-between gap-3">
            <h2 class="text-2xl font-bold">{{ plan.label }}</h2>
            <span v-if="plan.current" class="rounded-full bg-primary px-3 py-1 text-sm font-semibold text-primary-fg">
              {{ t("web.plan.yourPlan") }}
            </span>
          </div>
          <p class="mt-1 min-h-6 text-sm text-ink-muted">{{ tagline(plan.name) }}</p>

          <p class="mt-6 flex items-baseline gap-2">
            <span class="text-3xl font-extrabold">{{ priceText(plan.priceUsdCents) }}</span>
            <span v-if="plan.priceUsdCents" class="text-sm text-ink-muted">{{ t("web.plan.monthShort") }}</span>
          </p>

          <div class="mt-6">
            <!-- Never `disabled` while saving: a disabled button would drop the keyboard focus. -->
            <button
              v-if="plan.current && info.current.renews !== null"
              type="button"
              class="btn-secondary w-full"
              :aria-busy="switching"
              @click="switchRenewal(!info.current.renews)"
            >
              {{ t(info.current.renews ? "web.plan.renewalTurnOff" : "web.plan.renewalTurnOn") }}
            </button>
            <button v-else-if="plan.current" type="button" class="btn-secondary w-full" disabled>
              {{ t("web.plan.currentButton") }}
            </button>
            <button
              v-else-if="plan.buyable && info.checkout"
              type="button"
              class="btn-primary w-full"
              :disabled="buying !== null"
              @click="buy(plan.name)"
            >
              {{ t("web.plan.buy", { plan: plan.label }) }}
            </button>
            <a v-else-if="plan.buyable" class="btn-primary w-full" :href="info.upgradeUrl" target="_blank" rel="noopener">
              {{ t("web.plan.upgrade") }}
            </a>
            <p v-else class="flex min-h-11 items-center justify-center text-sm text-ink-muted">
              {{ t("web.plan.includedInYours") }}
            </p>
          </div>

          <div class="mt-6 border-t border-line pt-6">
            <h3 class="text-sm font-semibold text-ink-muted">{{ t("web.plan.whatsIncluded") }}</h3>
            <ul class="mt-3 space-y-3">
              <li v-for="line in lines(plan)" :key="line" class="flex items-start gap-3 text-base">
                <Check class="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
                <span>{{ line }}</span>
              </li>
            </ul>
          </div>
        </article>
      </template>
      <template v-else>
        <div v-for="slot in 3" :key="slot" class="h-96 animate-pulse rounded-3xl bg-surface-muted" />
      </template>
    </div>

    <p v-if="info" class="mt-6 flex items-center gap-2 text-sm text-ink-muted">
      <LockKeyhole class="size-4 shrink-0" aria-hidden="true" />
      {{ info.checkout ? t("web.plan.buyHint") : t("web.plan.upgradeHint") }}
    </p>
    <a
      v-if="info?.checkout"
      href="https://polyglot.monster/terms/"
      target="_blank"
      rel="noopener"
      class="mt-2 inline-flex min-h-11 items-center text-sm text-ink-muted underline underline-offset-4 hover:text-ink"
    >
      {{ t("web.plan.terms") }}
    </a>
    <div v-if="info?.personal.length" class="mt-6 flex items-start gap-3 rounded-2xl bg-primary-soft px-4 py-3 text-base text-primary-soft-fg">
      <Gift class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <div class="min-w-0">
        <h2 class="font-semibold">{{ t("web.promo.yours") }}</h2>
        <ul>
          <li v-for="(grant, index) in info.personal" :key="index">
            {{ grant.expiresAt
              ? t("web.promo.openUntil", { date: longDate(grant.expiresAt), features: featureNames(grant.features) })
              : t("web.promo.openForever", { features: featureNames(grant.features) }) }}
          </li>
        </ul>
      </div>
    </div>
    <a v-if="info" href="/promo/" class="mt-2 inline-flex min-h-11 items-center text-sm text-ink-muted underline underline-offset-4 hover:text-ink">
      {{ t("web.promo.haveCode") }}
    </a>
  </section>
</template>

<script setup lang="ts">
import { formatPlanPrice } from "@polyglot/core/plan-price";
import { Check, CircleAlert, CircleCheck, Gift, LockKeyhole } from "lucide-vue-next";
import { onBeforeUnmount, onMounted, ref } from "vue";
import { api } from "../lib/api";
import { pollLoop } from "../lib/poll-loop";
import { t } from "../lib/i18n";
import { longDate } from "../lib/long-date";
import { featureNames } from "../lib/promo";
import type { PlanInfo, PlanOffer, SettleOutcome } from "../lib/types";

// The features the bot's plan screen names; retired keys still listed by old plan rows stay unnamed.
const NAMED_FEATURES = ["clarification", "pronunciation", "voiceInput", "mentor", "etymology"];
const TAGLINES = new Set(["free", "plus", "pro"]);
const RECHECK_MS = 3000;
const RECHECKS = 10;

const info = ref<PlanInfo | null>(null);
const failed = ref(false);
const notice = ref<{ text: string; tone: "ok" | "bad" } | null>(null);
const buying = ref<string | null>(null);
const switching = ref(false);

const OUTCOME_NOTICE: Record<SettleOutcome, { key: string; tone: "ok" | "bad" }> = {
  granted: { key: "web.plan.paid", tone: "ok" },
  already: { key: "web.plan.paid", tone: "ok" },
  pending: { key: "web.plan.paymentPending", tone: "ok" },
  failed: { key: "web.plan.paymentFailed", tone: "bad" },
  unknown: { key: "web.plan.paymentFailed", tone: "bad" },
};

function lines(plan: PlanOffer): string[] {
  return [
    plan.translationLimit === null
      ? t("web.plan.translationsUnlimited")
      : t("web.plan.translations", { count: plan.translationLimit }),
    ...(plan.video ? [t("web.plan.video")] : []),
    ...NAMED_FEATURES.filter((key) => plan.features.includes(key)).map((key) => t(`web.plan.feature.${key}`)),
  ];
}

function tagline(name: string): string {
  return TAGLINES.has(name) ? t(`web.plan.tagline.${name}`) : "";
}

function priceText(cents: number | null): string {
  if (cents === null) return "—";
  if (cents === 0) return t("web.plan.free");
  return formatPlanPrice(cents);
}

function periodKey(current: PlanInfo["current"]): string {
  if (current.trial) return "web.plan.trial";
  if (current.renews === null) return "web.plan.activeUntil";
  return current.renews ? "web.plan.renewsOn" : "web.plan.renewalOff";
}

async function switchRenewal(on: boolean): Promise<void> {
  if (switching.value || !info.value) return;
  switching.value = true;
  notice.value = null;
  try {
    info.value.current.renews = (await api.setRenewal(on)).renews;
  } catch {
    notice.value = { text: t("web.common.error"), tone: "bad" };
  } finally {
    switching.value = false;
  }
}

async function buy(plan: string): Promise<void> {
  buying.value = plan;
  try {
    const { url } = await api.checkout(plan);
    window.location.assign(url);
  } catch {
    buying.value = null;
    notice.value = { text: t("web.plan.checkoutFailed"), tone: "bad" };
  }
}

// Back from the payment page: `?charge=<id>`. Settle before loading, so the card
// already shows the new plan; then drop the id so a reload does not repeat it.
async function settle(chargeId: string): Promise<SettleOutcome | null> {
  try {
    const { outcome } = await api.settlePayment(chargeId);
    const { key, tone } = OUTCOME_NOTICE[outcome];
    notice.value = { text: t(key), tone };
    return outcome;
  } catch {
    notice.value = { text: t("web.plan.paymentPending"), tone: "ok" };
    return null;
  }
}

async function loadPlan(): Promise<void> {
  try {
    info.value = await api.plan();
    failed.value = false;
  } catch {
    failed.value = true;
  }
}

// A bank that confirms a little later: ask again for about half a minute, then show the new plan by itself,
// instead of telling the learner to refresh.
let recheck: ReturnType<typeof pollLoop> | null = null;

async function settleReturn(): Promise<void> {
  const chargeId = new URLSearchParams(window.location.search).get("charge");
  if (!chargeId) return;
  window.history.replaceState(null, "", window.location.pathname);
  const outcome = await settle(chargeId);
  if (outcome !== null && outcome !== "pending") return;
  recheck = pollLoop(
    async () => {
      const next = await settle(chargeId);
      if (next === "granted" || next === "already") await loadPlan();
      return next === null || next === "pending";
    },
    { intervalMs: RECHECK_MS, maxTries: RECHECKS, onGiveUp: () => undefined },
  );
  recheck.start();
}

onMounted(async () => {
  await settleReturn();
  await loadPlan();
});
onBeforeUnmount(() => recheck?.stop());
</script>
