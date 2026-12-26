import { PAID_FEATURE_IDS, planIncludes } from "@polyglot/core/paid-features";
import { formatPlanPrice } from "@polyglot/core/plan-price";
import { isCounted, openedIn, PLAN_ROWS, type PlanRowId, planGives, planRows } from "../lib/plan-rows";
import { pollLoop } from "../lib/poll-loop";
import { type RenewalOffReason, renewalOffReport } from "../lib/renewal-off";
import type { PlanInfo, PlanOffer, SettleOutcome, WelcomeOffer } from "../lib/types";
import type { Api } from "./api";
import type { Language } from "./language";
import type { Learner } from "./learner";
import type { Offers } from "./offers";
import type { Pages } from "./ports";
import { createStore, type Store } from "./store";
import type { Toasts } from "./toasts";
import { isOfferEnded, offerButton, offerDeadline } from "./welcome-offer";

const TAGLINES = new Set(["free", "plus", "pro"]);
const RECHECK_MS = 3000;
const RECHECKS = 10;

type Tone = "ok" | "bad";
const OUTCOMES: Record<SettleOutcome, { key: string; tone: Tone }> = {
  granted: { key: "web.plan.paid", tone: "ok" },
  already: { key: "web.plan.paid", tone: "ok" },
  pending: { key: "web.plan.paymentPending", tone: "ok" },
  failed: { key: "web.plan.paymentFailed", tone: "bad" },
  unknown: { key: "web.plan.paymentFailed", tone: "bad" },
};
const isPaid = (outcome: SettleOutcome | null) => outcome === "granted" || outcome === "already";
/** Null: nobody knows yet. */
const isOpen = (outcome: SettleOutcome | null) => outcome === null || outcome === "pending";

export interface PlansState {
  info: PlanInfo | null;
  failed: boolean;
  /** `key` names the text. */
  notice: { key: string; tone: Tone } | null;
  /** The plan whose payment page is being opened. */
  buying: string | null;
  switching: boolean;
}

/** What the date of the plan means. */
export function periodKey({ trial, renews }: PlanInfo["current"]): string {
  if (trial) return "web.plan.trial";
  if (renews === null) return "web.plan.activeUntil";
  return renews ? "web.plan.renewsOn" : "web.plan.renewalOff";
}

export interface Plans extends Store<PlansState> {
  open: () => Promise<void>;
  /** `offer`: at the price of the first offer, as long as it holds. */
  buy: (plan: string, offer?: boolean) => Promise<void>;
  offerOf: (plan: PlanOffer) => WelcomeOffer | null;
  deadlineOf: (offer: WelcomeOffer) => string;
  buttonOf: (offer: WelcomeOffer) => string;
  /** True when it is on again. */
  turnRenewalOn: () => Promise<boolean>;
  renewalIs: (renews: boolean) => void;
  tagline: (plan: string) => string;
  priceOf: (plan: PlanOffer) => string;
  linesOf: (plan: PlanOffer) => string[];
  stop: () => void;
}

/** The page of plans. `chargeId`: the learner is back from the payment page. */
export function createPlans(
  ports: {
    api: Pick<Api, "checkout" | "plan" | "setRenewal" | "settlePayment">;
    learner: Pick<Learner, "get" | "refresh" | "subscribe">;
    pages: Pick<Pages, "go">;
    language: Pick<Language, "code" | "t">;
  },
  chargeId: string | null,
): Plans {
  const { api, learner, pages, language } = ports;
  const { t } = language;
  const { get, set, subscribe } = createStore<PlansState>({
    info: null,
    failed: false,
    notice: null,
    buying: null,
    switching: false,
  });

  async function load(): Promise<void> {
    try {
      set({ info: await api.plan(), failed: false });
    } catch {
      // Plans already on the screen stay there: only a page with nothing to show is a failed one.
      set({ failed: get().info === null });
    }
  }

  // The menu and this page name the same plan: when it changed elsewhere, both follow.
  let known = learner.get().me?.plan;
  const unfollow = learner.subscribe(() => {
    const plan = learner.get().me?.plan;
    if (plan === known) return;
    known = plan;
    const { info } = get();
    if (plan && info && info.current.name !== plan) void load();
  });

  function renewalIs(renews: boolean): void {
    const { info } = get();
    if (info) set({ info: { ...info, current: { ...info.current, renews } } });
  }

  async function settle(charge: string): Promise<SettleOutcome | null> {
    try {
      const { outcome } = await api.settlePayment(charge);
      set({ notice: OUTCOMES[outcome] });
      if (isPaid(outcome)) void learner.refresh();
      return outcome;
    } catch {
      set({ notice: OUTCOMES.pending });
      return null;
    }
  }
  // A bank that confirms a little later: ask again for about half a minute, then show the new plan by itself,
  // instead of telling the learner to refresh.
  const recheck = (charge: string) =>
    pollLoop(
      async () => {
        const outcome = await settle(charge);
        if (isPaid(outcome)) await load();
        return isOpen(outcome);
      },
      { intervalMs: RECHECK_MS, maxTries: RECHECKS, onGiveUp: () => undefined },
    );
  let checking: ReturnType<typeof pollLoop> | undefined;

  return {
    get,
    subscribe,
    renewalIs,
    async open() {
      // Settled before loading, so the card already shows the new plan.
      if (chargeId && isOpen(await settle(chargeId))) {
        checking = recheck(chargeId);
        checking.start();
      }
      await load();
    },
    offerOf({ name }) {
      const offer = get().info?.offer;
      return offer?.plan === name ? offer : null;
    },
    deadlineOf: ({ endsAt }) => offerDeadline(language, endsAt),
    buttonOf: (offer) => offerButton(language, offer),
    async buy(plan, offer = false) {
      set({ buying: plan });
      try {
        pages.go((await api.checkout(plan, offer)).url);
      } catch (error) {
        const ended = isOfferEnded(error);
        set({ buying: null, notice: { key: ended ? "web.offer.ended" : "web.plan.checkoutFailed", tone: "bad" } });
        // The page now shows the price that will be charged.
        if (ended) void load();
      }
    },
    async turnRenewalOn() {
      if (get().switching) return false;
      set({ switching: true, notice: null });
      try {
        renewalIs((await api.setRenewal(true)).renews);
        return true;
      } catch {
        set({ notice: { key: "web.common.error", tone: "bad" } });
        return false;
      } finally {
        set({ switching: false });
      }
    },
    tagline: (plan) => (TAGLINES.has(plan) ? t(`web.plan.tagline.${plan}`) : ""),
    priceOf({ priceUsdCents }) {
      if (priceUsdCents === null) return "—";
      return priceUsdCents === 0 ? t("web.plan.free") : formatPlanPrice(priceUsdCents);
    },
    linesOf(plan) {
      const { translationLimit } = plan;
      const included: PlanRowId[] = PAID_FEATURE_IDS.filter((id) => planIncludes(plan, id));
      return [
        translationLimit === null
          ? t("web.plan.translationsUnlimited")
          : t("web.plan.translations", { count: translationLimit }),
        ...[...included, ...openedIn(plan, get().info?.plans ?? [])].map((id) => t(PLAN_ROWS[id].label)),
      ];
    },
    stop() {
      unfollow();
      checking?.stop();
    },
  };
}

export interface RenewalOffState {
  reason: RenewalOffReason | null;
  comment: string;
  sending: boolean;
  failed: boolean;
}

export interface RenewalOff extends Store<RenewalOffState> {
  write: (part: Partial<Pick<RenewalOffState, "comment" | "reason">>) => void;
  /** Shown anew: the last failure is over. */
  begin: () => void;
  /** Whether the plan renews now; null when that could not be changed. `plan`: its name, for whoever reads the answer. */
  turnOff: (plan: string) => Promise<boolean | null>;
}

export function createRenewalOff(ports: {
  api: Pick<Api, "report" | "setRenewal">;
  toasts: Pick<Toasts, "done">;
  language: Pick<Language, "t">;
}): RenewalOff {
  const { api, toasts, language } = ports;
  const { get, set, subscribe } = createStore<RenewalOffState>({
    reason: null,
    comment: "",
    sending: false,
    failed: false,
  });

  // After the switch and apart from it: leaving must never depend on the answer being delivered.
  async function sendAnswer(plan: string): Promise<void> {
    const report = renewalOffReport(plan, get().reason, get().comment);
    if (!report) return;
    set({ reason: null, comment: "" });
    try {
      await api.report(report);
      toasts.done(language.t("web.report.sent"));
    } catch {
      // The renewal is off, which is what was asked for; an error here would read as if it were not.
    }
  }

  return {
    get,
    subscribe,
    write: set,
    begin: () => set({ failed: false }),
    async turnOff(plan) {
      if (get().sending) return null;
      set({ sending: true, failed: false });
      try {
        const { renews } = await api.setRenewal(false);
        void sendAnswer(plan);
        return renews;
      } catch {
        set({ failed: true });
        return null;
      } finally {
        set({ sending: false });
      }
    },
  };
}

export interface PlanTableState {
  /** Kept after closing: the sheet must not empty while it slides away. */
  shown: PlanRowId | null;
  info: PlanInfo | null;
  failed: boolean;
}

/** What was pressed comes first, where the eye lands; the rest keep the plans' own order. */
export const rowsOf = ({ shown, info }: PlanTableState): PlanRowId[] =>
  shown === null ? [] : [...new Set([shown, ...planRows(info?.plans ?? [])])];
export const cellsOf = ({ info }: PlanTableState, id: PlanRowId) =>
  (info?.plans ?? []).map((plan) => ({ plan, gives: planGives(plan, id) }));
export const planNameOf = ({ info }: PlanTableState): string | undefined =>
  info?.plans.find((plan) => plan.current)?.label;
/** The plans that have what was pressed. */
export function sellersOf({ shown, info }: PlanTableState): string {
  const sells = (plan: PlanOffer) => shown !== null && !isCounted(shown) && planGives(plan, shown);
  return (info?.plans ?? [])
    .filter(sells)
    .map(({ label }) => label)
    .join(", ");
}

export interface PlanTable extends Store<PlanTableState> {
  show: (feature: PlanRowId) => Promise<void>;
}

/** The plans side by side over any page, for the feature that was pressed as locked. */
export function createPlanTable(ports: {
  api: Pick<Api, "plan">;
  learner: Pick<Learner, "get" | "refresh">;
  offers: Pick<Offers, "close">;
  toasts: Pick<Toasts, "done">;
  language: Pick<Language, "t">;
}): PlanTable {
  const { api, learner, offers, toasts, language } = ports;
  const { get, set, subscribe } = createStore<PlanTableState>({ shown: null, info: null, failed: false });

  /**
   * True when a feature pressed as locked is in fact open: bought in the bot, or by a code, while this page stood open.
   * Every lock on the page follows. The page used to reload here instead, which took the card away and looked like a freeze.
   */
  async function openedMeanwhile(id: PlanRowId, { current }: PlanInfo): Promise<boolean> {
    if (isCounted(id) || !current.features.includes(id)) return false;
    await learner.refresh();
    return learner.get().me?.access?.[id] === "ok";
  }

  return {
    get,
    subscribe,
    async show(feature) {
      set({ shown: feature, failed: false });
      try {
        const info = await api.plan();
        if (await openedMeanwhile(feature, info)) {
          toasts.done(language.t("web.paid.nowOpen"));
          offers.close();
        } else set({ info });
      } catch {
        set({ failed: true });
      }
    },
  };
}
