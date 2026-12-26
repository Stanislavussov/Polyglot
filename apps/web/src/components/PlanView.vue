<template>
  <section>
    <header>
      <h1 class="page-title">{{ t("web.plan.title") }}</h1>
      <!-- Two lines of room below desktop width: the line that replaces the subtitle may be shorter, and the plans must not jump up. -->
      <p ref="statusLine" tabindex="-1" class="mt-3 min-h-[3.25rem] text-base text-ink-muted lg:min-h-0" aria-live="polite">
        <template v-if="info">
          {{ t("web.plan.currentLine", { plan: info.current.label }) }}<!-- An element of its own: a browser's page translation swaps bare text nodes, and Vue then updates a detached one.
          --><span v-if="info.current.periodEnd">{{ ` · ${t(periodKey(info.current), { date: longDate(info.current.periodEnd), price: formatPlanPrice(info.current.renewalPriceCents ?? 0) })}` }}</span>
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

          <p v-if="plan.upgrade" class="mt-4 rounded-2xl bg-primary-soft px-4 py-3 text-primary-soft-fg">
            <span class="block text-xl font-bold">{{ t("web.plan.payNow", { price: formatPlanPrice(plan.upgrade.payNowCents) }) }}</span>
            <span class="mt-1 block text-sm">{{ t("web.plan.creditNote", { price: formatPlanPrice(plan.upgrade.creditCents), plan: info.current.label }) }}</span>
          </p>
          <p v-else-if="plan.buyable && info.checkout && info.current.trial && info.current.periodEnd" class="mt-4 rounded-2xl bg-primary-soft px-4 py-3 text-sm text-primary-soft-fg">
            {{ t("web.plan.trialKept", { date: longDate(info.current.periodEnd) }) }}
          </p>

          <div class="mt-6">
            <!-- Never `disabled` while saving: a disabled button would drop the keyboard focus. -->
            <button
              v-if="plan.current && info.current.renews === false"
              type="button"
              class="btn-secondary w-full"
              :aria-busy="switching"
              @click="turnRenewalOn"
            >
              {{ t("web.plan.renewalTurnOn") }}
            </button>
            <!-- A given plan and the free week are on sale to whoever holds them: the paid month starts where they end. -->
            <button v-else-if="plan.current && !plan.buyable" type="button" class="btn-secondary w-full" disabled>
              {{ t("web.plan.currentButton") }}
            </button>
            <template v-else-if="plan.buyable && info.checkout">
              <button type="button" class="btn-primary w-full !whitespace-normal text-balance text-center" :disabled="buying !== null" @click="buy(plan.name)">
                {{ t("web.plan.buy", { plan: plan.label, price: formatPlanPrice(plan.upgrade?.payNowCents ?? plan.priceUsdCents ?? 0) }) }}
              </button>
              <p v-if="info.recurring" class="mt-2 text-balance text-center text-sm text-ink-muted">
                {{ t("web.plan.thenMonthly", { price: formatPlanPrice(plan.priceUsdCents ?? 0) }) }}
              </p>
            </template>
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

    <!-- The law wants this way out prominent for as long as it is open (Civil Code § 1830a), so it is not a quiet link. -->
    <div v-for="offer in info?.withdrawable" :key="offer.paymentId" class="card mt-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <p class="min-w-0 text-base">
        {{ t("web.plan.withdraw.offer", { plan: offer.planLabel, date: longDate(offer.paidAt), price: formatPlanPrice(offer.amountMinor), until: longDate(offer.until) }) }}
      </p>
      <button type="button" class="btn-secondary shrink-0 !whitespace-normal text-center" @click="askWithdrawal(offer)">
        {{ t("web.plan.withdraw.button") }}
      </button>
    </div>

    <p v-if="info" class="mt-6 flex items-center gap-2 text-sm text-ink-muted">
      <LockKeyhole class="size-4 shrink-0" aria-hidden="true" />
      {{ t(hintKey(info)) }}
    </p>
    <p v-if="info?.checkout" class="mt-2 text-sm text-ink-muted">{{ t("web.plan.withdrawHint") }}</p>
    <a
      v-if="info?.checkout"
      :href="termsUrl(lang)"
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
              ? t("web.promo.openUntil", { date: longDate(grant.expiresAt), features: giftNames(grant) })
              : t("web.promo.openForever", { features: giftNames(grant) }) }}
          </li>
        </ul>
      </div>
    </div>
    <a v-if="info" href="/promo/" class="mt-2 inline-flex min-h-11 items-center text-sm text-ink-muted underline underline-offset-4 hover:text-ink">
      {{ t("web.promo.haveCode") }}
    </a>
    <!-- Last on the page and quiet, away from the plans on sale (owner, 2026-12-25), yet always in plain sight. -->
    <div v-if="info?.current.renews" class="mt-2">
      <button
        type="button"
        class="inline-flex min-h-11 items-center text-left text-sm text-ink-muted underline underline-offset-4 hover:text-ink"
        @click="leaving = true"
      >
        {{ t("web.plan.renewalTurnOff") }}
      </button>
    </div>
    <RenewalOffSheet
      v-if="info?.current.periodEnd"
      :open="leaving"
      :plan="info.current.label"
      :until="longDate(info.current.periodEnd)"
      @close="leaving = false"
      @switched="(renews) => info && (info.current.renews = renews)"
      @close-auto-focus="onSheetClosed"
    />
    <WithdrawalSheet
      v-if="withdrawing"
      :key="withdrawing.paymentId"
      :open="withdrawalOpen"
      :offer="withdrawing"
      @close="withdrawalOpen = false"
      @withdrawn="onWithdrawn"
      @close-auto-focus="onWithdrawalClosed"
    />
  </section>
</template>

<script setup lang="ts">
import { PAID_FEATURE_IDS, planIncludes } from "@polyglot/core/paid-features";
import { formatPlanPrice } from "@polyglot/core/plan-price";
import { Check, CircleAlert, CircleCheck, Gift, LockKeyhole } from "lucide-vue-next";
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { api } from "../lib/api";
import { pollLoop } from "../lib/poll-loop";
import { lang, t } from "../lib/i18n";
import { termsUrl } from "../lib/legal";
import { longDate } from "../lib/long-date";
import { me, refreshMe } from "../lib/me-store";
import { openedIn, PAID_FEATURES, PLAN_ROWS } from "../lib/paid-features";
import { giftNames } from "../lib/promo";
import type { PlanInfo, PlanOffer, SettleOutcome, WithdrawalOffer } from "../lib/types";
import RenewalOffSheet from "./RenewalOffSheet.vue";
import WithdrawalSheet from "./WithdrawalSheet.vue";

const TAGLINES = new Set(["free", "plus", "pro"]);
const RECHECK_MS = 3000;
const RECHECKS = 10;

const info = ref<PlanInfo | null>(null);
const failed = ref(false);
const notice = ref<{ text: string; tone: "ok" | "bad" } | null>(null);
const buying = ref<string | null>(null);
const switching = ref(false);
const leaving = ref(false);
const statusLine = ref<HTMLElement | null>(null);
const withdrawing = ref<WithdrawalOffer | null>(null);
const withdrawalOpen = ref(false);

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
    ...PAID_FEATURE_IDS.filter((id) => planIncludes(plan, id)).map((id) => t(PAID_FEATURES[id].label)),
    ...openedIn(plan, info.value?.plans ?? []).map((id) => t(PLAN_ROWS[id].label)),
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

function hintKey({ checkout, recurring }: PlanInfo): string {
  if (!checkout) return "web.plan.upgradeHint";
  return recurring ? "web.plan.buyHint" : "web.plan.buyOnceHint";
}

function periodKey(current: PlanInfo["current"]): string {
  if (current.trial) return "web.plan.trial";
  // No price = nothing left to charge: the plan was taken off sale.
  if (current.renews === null || current.renewalPriceCents === null) return "web.plan.activeUntil";
  return current.renews ? "web.plan.renewsOn" : "web.plan.renewalOff";
}

// Either switch takes its own button away, so focus goes to the line that says what is set now.
function onSheetClosed(event: Event): void {
  if (info.value?.current.renews) return;
  event.preventDefault();
  statusLine.value?.focus();
}

function askWithdrawal(offer: WithdrawalOffer): void {
  withdrawing.value = offer;
  withdrawalOpen.value = true;
}

let withdrawn = false;

function onWithdrawn(email: string): void {
  const offer = withdrawing.value;
  if (!offer || !info.value) return;
  withdrawn = true;
  withdrawalOpen.value = false;
  notice.value = {
    text: t("web.plan.withdraw.done", { email, price: formatPlanPrice(offer.amountMinor) }),
    tone: "ok",
  };
  info.value.withdrawable = info.value.withdrawable.filter(({ paymentId }) => paymentId !== offer.paymentId);
  void loadPlan();
  void refreshMe();
}

// The button that opened the sheet is gone after a withdrawal, and the answer stands at the top of a long page.
function onWithdrawalClosed(event: Event): void {
  if (!withdrawn) return;
  withdrawn = false;
  event.preventDefault();
  statusLine.value?.focus();
}

async function turnRenewalOn(): Promise<void> {
  if (switching.value || !info.value) return;
  switching.value = true;
  notice.value = null;
  try {
    info.value.current.renews = (await api.setRenewal(true)).renews;
    await nextTick();
    statusLine.value?.focus();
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
    if (outcome === "granted" || outcome === "already") void refreshMe();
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
    // Plans already on the screen stay there: only a page with nothing to show is a failed one.
    failed.value = info.value === null;
  }
}

// The menu and this page name the same plan: when it changed elsewhere, both follow.
watch(
  () => me.value?.plan,
  (plan) => {
    if (plan && info.value && info.value.current.name !== plan) void loadPlan();
  },
);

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

// Back from the payment page, Safari shows this page as it was left: every Buy button still waiting.
function onPageShow(event: PageTransitionEvent): void {
  if (!event.persisted) return;
  buying.value = null;
  void loadPlan();
}

onMounted(async () => {
  window.addEventListener("pageshow", onPageShow);
  await settleReturn();
  await loadPlan();
});
onBeforeUnmount(() => {
  window.removeEventListener("pageshow", onPageShow);
  recheck?.stop();
});
</script>
