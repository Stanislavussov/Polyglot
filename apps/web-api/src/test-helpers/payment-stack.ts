import { once } from "node:events";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { settingsAdapter, subscriptionRepository, userRepository } from "@polyglot/adapter-db";
import { type MailMessage, type PlanLimitConfig, SettingsService, type Subscription } from "@polyglot/core";
import Fastify from "fastify";
import { vi } from "vitest";
import { userRoutes } from "../../../admin-api/src/routes/users.js";
import { arrangeOnboardedTranslator } from "../../../bot/src/test-helpers/integration/arrange.js";
import { uniqueTelegramId } from "../../../bot/src/test-helpers/integration/id-factory.js";
import { sweepRenewals } from "../../../bot/src/test-helpers/integration/renewal-sweep.js";
import { createWebCheckout } from "../checkout.js";
import { createComgateSandbox, type SandboxFaults } from "../dev/comgate-sandbox.js";
import { createWebHarness, type WebHarness } from "./web-harness.js";

const PRICES: Record<string, number> = { plus: 500, pro: 1000 };
const DAY_MS = 24 * 60 * 60 * 1000;

export interface Buyer {
  userId: number;
  telegramId: number;
  call(method: "GET" | "POST", url: string, payload?: unknown): Promise<{ status: number; body: unknown }>;
  /** Presses Buy on /plan and returns the payment page's id, before anything is paid. */
  openCheckout(plan: string): Promise<string>;
  /** Opens a checkout and pays it. */
  buy(plan: string): Promise<string>;
  plan(): Promise<string | undefined>;
  /** The running paid period; fails the test when there is none. */
  running(): Promise<Subscription>;
}

export interface PaymentStack {
  web: WebHarness;
  /** What the sandbox does wrong from now on. */
  faults: SandboxFaults;
  /** Every charge the sandbox holds for one saved card, renewals included. */
  taken(initialChargeId: string): number;
  /** Cents the sandbox returned of one charge. */
  returned(chargeId: string): number;
  /** Letters that left for this address, the web server's and the bot's. */
  letters(to: string): MailMessage[];
  /** How many letters for this address were refused while the mail was down. */
  refusedLetters(to: string): number;
  /** While true, no letter leaves. */
  mailDown(down: boolean): void;
  /** The follow-up that the bot runs while the database is awake, `minutes` later. */
  followUp(minutes: number): Promise<void>;
  buyer(): Promise<Buyer>;
  /** The customer's click on the payment page; the sandbox then notifies the web server. */
  press(chargeId: string, button: "paid" | "cancelled"): Promise<{ returnedTo: string }>;
  /** A server-to-server notification, as anybody on the internet could send one. */
  notify(payload: Record<string, string>, form?: boolean): Promise<number>;
  /** An admin's change of somebody's plan, through the panel's own endpoint; answers its status. */
  adminSetsPlan(buyer: Buyer, plan: string): Promise<number>;
  /** The bot's nightly renewal, `nights` after the running period ended (0 = the first night). */
  nightAfterEnd(buyers: Buyer | readonly Buyer[], nights?: number, env?: NodeJS.ProcessEnv): Promise<unknown>;
  close(): Promise<void>;
}

async function listen(server: Server): Promise<string> {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

/**
 * The whole card sale over real HTTP: the web server, a stand-in for Comgate, one Postgres, and the bot's renewal
 * sweep, each wired by the code production runs. Only Comgate itself is replaced.
 */
export async function createPaymentStack(): Promise<PaymentStack> {
  const catalog: PlanLimitConfig[] = (await new SettingsService(settingsAdapter).getPlanLimits()).map((plan) =>
    PRICES[plan.name] ? { ...plan, isActive: true, priceUsdCents: PRICES[plan.name] ?? null } : plan,
  );
  const web = await createWebHarness({ settings: { getPlanLimits: async () => catalog } });

  // Each side needs the other's address before it can listen.
  const origin = { sandbox: "", shop: "" };
  const faults: SandboxFaults = {};
  const sandbox = createComgateSandbox({
    merchant: "shop",
    secret: "shop-secret",
    faults,
    get notifyUrl() {
      return `${origin.shop}/api/payments/comgate/notify`;
    },
    get publicUrl() {
      return origin.sandbox;
    },
  });
  origin.sandbox = await listen(sandbox);
  const env: NodeJS.ProcessEnv = {
    COMGATE_MERCHANT: "shop",
    COMGATE_SECRET: "shop-secret",
    COMGATE_TEST: "on",
    COMGATE_RECURRING: "on",
    COMGATE_BASE_URL: `${origin.sandbox}/v2.0`,
    WEB_APP_ORIGIN: "https://learn.test",
  };
  const outbox: MailMessage[] = [];
  const refused: string[] = [];
  const mailbox = { down: false };
  const post = {
    mail: {
      async send(message: MailMessage) {
        if (mailbox.down) {
          refused.push(message.to);
          throw new Error("mail server is down");
        }
        outbox.push(message);
      },
    },
    documents: {
      terms: async (lang: "en" | "cs") => ({
        filename: `terms-${lang}.txt`,
        mime: "text/plain",
        bytes: new TextEncoder().encode("terms"),
      }),
    },
  };
  const hostedCheckout = createWebCheckout(env, web.services.settings, post);
  Object.assign(web.services, { hostedCheckout });
  origin.shop = await web.app.listen({ port: 0, host: "127.0.0.1" });

  const admin = Fastify();
  // The real app signs an admin in; here one is standing in, so that only the route itself is under test.
  admin.addHook("onRequest", async (request) => {
    request.adminUser = { adminId: 1, email: "admin@example.com", role: "superadmin" };
  });
  await admin.register(userRoutes);

  const press: PaymentStack["press"] = async (chargeId, button) => {
    const response = await fetch(`${origin.sandbox}/pay/${chargeId}/${button}`, { method: "POST", redirect: "manual" });
    return { returnedTo: response.headers.get("location") ?? "" };
  };

  return {
    web,
    faults,
    press,
    taken: (initialChargeId) => sandbox.paidCharges(initialChargeId),
    returned: (chargeId) => sandbox.refunded(chargeId),
    letters: (to) => outbox.filter((message) => message.to === to),
    refusedLetters: (to) => refused.filter((address) => address === to).length,
    mailDown: (down) => {
      mailbox.down = down;
    },
    followUp: async (minutes) => {
      vi.useFakeTimers({ now: Date.now() + minutes * 60_000, toFake: ["Date"] });
      try {
        await hostedCheckout?.finishOpenWork();
      } finally {
        vi.useRealTimers();
      }
    },

    async buyer() {
      const telegramId = uniqueTelegramId();
      const userId = await arrangeOnboardedTranslator(telegramId);
      const { cookie } = await web.login(telegramId);
      const call: Buyer["call"] = (method, url, payload) => web.call(cookie, method, url, payload);
      const openCheckout: Buyer["openCheckout"] = async (plan) => {
        const { status, body } = await call("POST", "/api/plan/checkout", { plan });
        if (status !== 200) throw new Error(`checkout of ${plan} answered ${status} ${JSON.stringify(body)}`);
        return (body as { url: string }).url.split("/pay/")[1] ?? "";
      };
      return {
        userId,
        telegramId,
        call,
        openCheckout,
        buy: async (plan) => {
          const chargeId = await openCheckout(plan);
          await press(chargeId, "paid");
          return chargeId;
        },
        plan: async () => (await userRepository.findById(userId))?.subscriptionPlan,
        running: async () => {
          const sub = await subscriptionRepository.findActiveByUser(userId);
          if (!sub) throw new Error(`user ${userId} has no running period`);
          return sub;
        },
      };
    },

    async notify(payload, form = false) {
      const response = await fetch(`${origin.shop}/api/payments/comgate/notify`, {
        method: "POST",
        headers: { "content-type": form ? "application/x-www-form-urlencoded" : "application/json" },
        body: form ? new URLSearchParams(payload).toString() : JSON.stringify(payload),
      });
      return response.status;
    },

    async adminSetsPlan({ userId }, plan) {
      return (await admin.inject({ method: "PUT", url: `/users/${userId}/plan`, payload: { plan } })).statusCode;
    },

    async nightAfterEnd(buyers, nights = 0, nightEnv = env) {
      const list = Array.isArray(buyers) ? (buyers as readonly Buyer[]) : [buyers as Buyer];
      const ends = await Promise.all(list.map(async (one) => (await one.running()).currentPeriodEnd.getTime()));
      const at = new Date(Math.max(...ends) + 60_000 + nights * DAY_MS);
      return sweepRenewals(
        list.map((one) => one.userId),
        { at, env: nightEnv, settings: web.services.settings, post },
      );
    },

    async close() {
      await Promise.all([web.app.close(), admin.close()]);
      sandbox.closeAllConnections();
      await new Promise((done) => sandbox.close(done));
    },
  };
}
