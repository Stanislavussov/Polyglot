import { errorFields, logEvent } from "../../observability/events.js";
import type { LegalDocumentsPort, MailMessage, MailPort } from "../../ports/mail.port.js";
import type { Payment, PaymentRepository } from "../../ports/payment.repository.js";
import type { SubscriptionRepository } from "../../ports/subscription.repository.js";
import type { SubscriptionPlan } from "../../ports/user.repository.js";
import type { Withdrawal, WithdrawalRepository } from "../../ports/withdrawal.repository.js";
import { isSupported, type SupportedLang, t } from "../i18n/index.js";
import { formatPlanPrice } from "./plan-price.js";
import { SELLER_LINE, SUPPORT_MAILBOX } from "./seller.js";
import { fourteenDaysAfter, SELLER_ZONE, sellerDate } from "./withdrawal-period.js";

const DAY_MS = 24 * 60 * 60 * 1000;
/** How long a letter that could not be sent is still worth sending. */
const LETTER_AGE_MS = 14 * DAY_MS;
/** A letter sent right after the request gets this long before the sweep repeats it. */
const RETRY_AFTER_MS = 10 * 60 * 1000;

function letterMoment(date: Date, lang: SupportedLang): string {
  const day = sellerDate(date, lang);
  const time = new Intl.DateTimeFormat(lang, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone: SELLER_ZONE,
    timeZoneName: "shortOffset",
  }).format(date);
  return `${day}, ${time}`;
}

export interface LetterDeps {
  /** Null while the server has no mailbox to send from: nothing is confirmed, and the log says so. */
  mail: MailPort | null;
  documents: LegalDocumentsPort;
  payments: Pick<PaymentRepository, "findById" | "findUnconfirmed" | "markConfirmed">;
  withdrawals: Pick<WithdrawalRepository, "findUnconfirmed" | "markConfirmed">;
  subscriptions: Pick<SubscriptionRepository, "findById">;
  langOf(userId: number): Promise<string | undefined>;
  labelOf(plan: SubscriptionPlan): Promise<string>;
  /** The Plans page, where the renewal and the withdrawal are. */
  planUrl: string;
  /** Whether bought plans are charged again each month. */
  renews: boolean;
  now?: () => Date;
}

/**
 * The letters the law and the card gateway ask for: the order with the terms after a purchase (Civil Code § 1824a,
 * § 1827), a receipt after each monthly charge, and the receipt of a withdrawal (§ 1830a). None of these is awaited by a
 * request, and none throws: what fails is sent by a later sweep.
 */
export function createPurchaseLetters(deps: LetterDeps) {
  const now = deps.now ?? (() => new Date());

  async function langFor(userId: number): Promise<SupportedLang> {
    const lang = await deps.langOf(userId);
    return lang && isSupported(lang) ? lang : "en";
  }

  const signed = (paragraphs: string[]) => [...paragraphs, `${SELLER_LINE}\n${SUPPORT_MAILBOX}`].join("\n\n");

  async function purchaseLetter(payment: Payment & { paidAt: Date }, to: string): Promise<Omit<MailMessage, "from">> {
    const lang = await langFor(payment.userId);
    const sub = payment.subscriptionId === null ? null : await deps.subscriptions.findById(payment.subscriptionId);
    if (!sub) throw new Error(`payment ${payment.id} opened no period`);
    const facts = {
      plan: await deps.labelOf(payment.plan),
      price: formatPlanPrice(payment.amountMinor),
      monthly: formatPlanPrice(payment.monthlyAmountMinor ?? payment.amountMinor),
      date: sellerDate(payment.paidAt, lang),
      until: sellerDate(sub.currentPeriodEnd, lang),
      order: payment.chargeId,
      url: deps.planUrl,
    };
    if (payment.renewsFrom) {
      return {
        to,
        subject: t("mail.renewal.subject", lang, facts),
        text: signed([t("mail.renewal.text", lang, facts), t("mail.renewal.next", lang, facts)]),
      };
    }
    return {
      to,
      subject: t("mail.purchase.subject", lang, facts),
      text: signed([
        t("mail.purchase.text", lang, facts),
        t(deps.renews ? "mail.purchase.renews" : "mail.purchase.once", lang, facts),
        t("mail.purchase.withdraw", lang, {
          ...facts,
          deadline: sellerDate(fourteenDaysAfter(payment.paidAt), lang),
          button: t("web.plan.withdraw.button", lang),
          email: SUPPORT_MAILBOX,
        }),
        t("mail.purchase.terms", lang),
      ]),
      attachments: [await deps.documents.terms(lang === "cs" ? "cs" : "en")],
    };
  }

  /** Whether it went out; a failure is logged and left for the sweep. */
  async function send(
    about: Record<string, number>,
    write: () => Promise<Omit<MailMessage, "from">>,
  ): Promise<boolean> {
    try {
      if (!deps.mail) throw new Error("no mailbox to send from is configured");
      await deps.mail.send({ from: `Polyglot Monster <${SUPPORT_MAILBOX}>`, ...(await write()) });
      return true;
    } catch (error) {
      logEvent("purchase_mail.failed", { ...about, ...errorFields(error) }, "error");
      return false;
    }
  }

  async function confirmPayment(payment: Payment): Promise<void> {
    const { paidAt, email } = payment;
    if (!paidAt || payment.confirmedAt) return;
    const about = { paymentId: payment.id, userId: payment.userId };
    if (!email) return logEvent("purchase_mail.no_address", about, "error");
    if (await send(about, () => purchaseLetter({ ...payment, paidAt }, email))) {
      await deps.payments.markConfirmed(payment.id, now());
    }
  }

  async function confirmWithdrawal(withdrawal: Withdrawal): Promise<void> {
    const about = { withdrawalId: withdrawal.id, userId: withdrawal.userId };
    const sent = await send(about, async () => {
      const lang = await langFor(withdrawal.userId);
      return {
        to: withdrawal.email,
        subject: t("mail.withdrawal.subject", lang),
        text: signed([
          t("mail.withdrawal.text", lang, {
            moment: letterMoment(withdrawal.createdAt, lang),
            statement: withdrawal.statement,
            // Typed by a person: last, so that braces in it are not filled in.
            email: withdrawal.email,
            name: withdrawal.name,
          }),
          t("mail.withdrawal.refund", lang, { date: sellerDate(fourteenDaysAfter(withdrawal.createdAt), lang) }),
        ]),
      };
    });
    if (sent) await deps.withdrawals.markConfirmed(withdrawal.id, now());
  }

  /** Runs in the background, so an error here has nobody to go to but the log. */
  async function quietly(work: () => Promise<void>): Promise<void> {
    try {
      await work();
    } catch (error) {
      logEvent("purchase_mail.failed", errorFields(error), "error");
    }
  }

  return {
    paymentConfirmed: (paymentId: number) =>
      quietly(async () => {
        const payment = await deps.payments.findById(paymentId);
        if (payment) await confirmPayment(payment);
      }),
    withdrawalConfirmed: (withdrawal: Withdrawal) => quietly(() => confirmWithdrawal(withdrawal)),

    /** Letters that did not go out the first time. */
    sendMissing: () =>
      quietly(async () => {
        if (!deps.mail) return;
        const before = new Date(now().getTime() - RETRY_AFTER_MS);
        const since = new Date(now().getTime() - LETTER_AGE_MS);
        for (const payment of await deps.payments.findUnconfirmed(since, before)) await confirmPayment(payment);
        for (const withdrawal of await deps.withdrawals.findUnconfirmed(before)) await confirmWithdrawal(withdrawal);
      }),
  };
}
