<template>
  <section>
    <header>
      <h1 class="page-title">{{ t("web.plan.title") }}</h1>
      <!-- Two lines of room below desktop width, three on the narrowest phones: the line that replaces the subtitle may be shorter, and the plans must not jump up. -->
      <p ref="statusLine" tabindex="-1" class="mt-3 min-h-12 text-sm text-ink-muted max-[359px]:min-h-[4.5rem] lg:min-h-0" aria-live="polite">
        <template v-if="info">
          {{ t("web.plan.currentLine", { plan: info.current.label }) }}<!-- An element of its own: a browser's page translation swaps bare text nodes, and Vue then updates a detached one.
          --><span v-if="info.current.periodEnd">{{ ` · ${t(periodKey(info.current), { date: longDate(info.current.periodEnd, lang) })}` }}</span>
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
      {{ t(notice.key) }}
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
          <p class="mt-1 min-h-6 text-sm text-ink-muted">{{ screen.tagline(plan.name) }}</p>

          <template v-if="screen.offerOf(plan)">
            <p class="mt-6 text-sm font-semibold text-primary">{{ screen.deadlineOf(screen.offerOf(plan)!) }}</p>
            <OfferPrice class="mt-1" :offer="screen.offerOf(plan)!" :trial="info.current.trial" />
          </template>
          <p v-else class="mt-6 flex items-baseline gap-2">
            <span class="text-3xl font-extrabold">{{ screen.priceOf(plan) }}</span>
            <span v-if="plan.priceUsdCents" class="text-sm text-ink-muted">{{ t("web.plan.monthShort") }}</span>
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
            <button v-else-if="screen.offerOf(plan)" type="button" class="btn-primary w-full" :disabled="buying !== null" @click="screen.buy(plan.name, true)">
              {{ screen.buttonOf(screen.offerOf(plan)!) }}
            </button>
            <!-- A given plan is on sale to whoever holds it: the paid month starts where the gift ends. -->
            <button v-else-if="plan.current && (info.current.trial || !plan.buyable)" type="button" class="btn-secondary w-full" disabled>
              {{ t("web.plan.currentButton") }}
            </button>
            <button
              v-else-if="plan.buyable && info.checkout"
              type="button"
              class="btn-primary w-full"
              :disabled="buying !== null"
              @click="screen.buy(plan.name)"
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
              <li v-for="line in screen.linesOf(plan)" :key="line" class="flex items-start gap-3 text-base">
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
    <div v-if="info?.personal.length" class="mt-6 flex items-start gap-3 rounded-2xl bg-primary-soft px-4 py-3 text-base text-primary-soft-fg">
      <Gift class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
      <div class="min-w-0">
        <h2 class="font-semibold">{{ t("web.promo.yours") }}</h2>
        <ul>
          <li v-for="(grant, index) in info.personal" :key="index">
            {{ grant.expiresAt
              ? t("web.promo.openUntil", { date: longDate(grant.expiresAt, lang), features: giftNames(t, grant) })
              : t("web.promo.openForever", { features: giftNames(t, grant) }) }}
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
      :until="longDate(info.current.periodEnd, lang)"
      @close="leaving = false"
      @switched="screen.renewalIs"
      @close-auto-focus="onSheetClosed"
    />
  </section>
</template>

<script setup lang="ts">
import { Check, CircleAlert, CircleCheck, Gift, LockKeyhole } from "lucide-vue-next";
import { nextTick, onMounted, ref } from "vue";
import { createPlans, periodKey } from "../client/plan";
import { longDate } from "../lib/format";
import { giftNames } from "../lib/promo";
import { lang, t } from "../vue/i18n";
import { fieldsOf, useScreen } from "../vue/use-screen";
import OfferPrice from "./OfferPrice.vue";
import RenewalOffSheet from "./RenewalOffSheet.vue";

/** Back from the payment page: `?charge=<id>`. It leaves the address, so a reload does not settle it again. */
function takeCharge(): string | null {
  const charge = new URLSearchParams(window.location.search).get("charge");
  if (charge) window.history.replaceState(null, "", window.location.pathname);
  return charge;
}

const screen = useScreen(createPlans, takeCharge());
const { info, failed, notice, buying, switching } = fieldsOf(screen);
const leaving = ref(false);
const statusLine = ref<HTMLElement | null>(null);

// Either switch takes its own button away, so focus goes to the line that says what is set now.
function onSheetClosed(event: Event): void {
  if (info.value?.current.renews) return;
  event.preventDefault();
  statusLine.value?.focus();
}

async function turnRenewalOn(): Promise<void> {
  if (!(await screen.turnRenewalOn())) return;
  await nextTick();
  statusLine.value?.focus();
}

onMounted(screen.open);
</script>
