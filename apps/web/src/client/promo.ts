import { longDate } from "../lib/format";
import { featureNames } from "../lib/promo";
import type { PromoAnswer } from "../lib/types";
import type { Api } from "./api";
import type { Language } from "./language";
import type { Learner } from "./learner";
import { createStore, type Store } from "./store";

const DAY_MS = 24 * 60 * 60 * 1000;
const REFUSALS: Partial<Record<PromoAnswer["status"], string>> = {
  unknown: "web.promo.unknown",
  expired: "web.promo.expired",
  used_up: "web.promo.usedUp",
};

export interface PromoState {
  code: string;
  answer: PromoAnswer | null;
  checking: boolean;
  busy: boolean;
  failed: boolean;
}

export interface Promo extends Store<PromoState> {
  write: (code: string) => void;
  check: () => Promise<void>;
  activate: () => Promise<void>;
  /** How long the gift would stay open. */
  offer: () => string;
  refusal: () => string | null;
  success: () => string | null;
}

/** `code`: the one a link brought, if any. */
export function createPromo(
  ports: {
    api: Pick<Api, "activatePromo" | "checkPromo">;
    learner: Pick<Learner, "refresh">;
    language: Pick<Language, "code" | "t">;
  },
  code: string,
): Promo {
  const { api, learner, language } = ports;
  const { t } = language;
  const { get, set, subscribe } = createStore<PromoState>({
    code,
    answer: null,
    checking: code !== "",
    busy: false,
    failed: false,
  });
  const dateOf = (value: string | Date) => longDate(value, language.code());

  async function ask(request: Promise<PromoAnswer>): Promise<void> {
    set({ failed: false });
    try {
      set({ answer: await request });
    } catch {
      set({ failed: true });
    }
  }

  return {
    get,
    subscribe,
    write: (typed) => set({ code: typed }),
    async check() {
      set({ checking: true });
      await ask(api.checkPromo(get().code));
      set({ checking: false });
    },
    async activate() {
      set({ busy: true });
      await ask(api.activatePromo(get().code));
      if (get().answer?.status === "granted") void learner.refresh();
      set({ busy: false });
    },
    offer() {
      const { answer } = get();
      if (answer?.status !== "open") return "";
      if (answer.days === null) return t("web.promo.offerForever");
      return t("web.promo.offerUntil", { date: dateOf(new Date(Date.now() + answer.days * DAY_MS)) });
    },
    refusal() {
      const { answer } = get();
      if (answer?.status === "has_plan") return t("web.promo.hasPlan", { plan: answer.plan });
      const key = answer && REFUSALS[answer.status];
      return key ? t(key) : null;
    },
    success() {
      const { answer } = get();
      if (answer?.status !== "included" && answer?.status !== "granted" && answer?.status !== "already") return null;
      const features = answer.plan ?? featureNames(t, answer.features);
      if (answer.status === "included") return t("web.promo.included", { features });
      const { status, expiresAt } = answer;
      const open = expiresAt
        ? t("web.promo.openUntil", { date: dateOf(expiresAt), features })
        : t("web.promo.openForever", { features });
      if (status === "granted") return open;
      const used = t("web.promo.alreadyUsed");
      return expiresAt && Date.parse(expiresAt) <= Date.now() ? used : `${used} ${open}`;
    },
  };
}
