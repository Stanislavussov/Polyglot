import { randomUUID } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createComgateProvider } from "@polyglot/adapter-payments";
import { PLAN_CURRENCY } from "@polyglot/core";
import { config as dotenvConfig } from "dotenv";

// One test payment against the real Comgate host with the shop's own keys: proves
// the credentials, the `test` flag and the request shape before any user can pay.
// Comgate has no separate test host — `test: true` on the live API is the test mode.

const say = (line: string) => process.stdout.write(`${line}\n`);
const fail = (line: string) => {
  process.stderr.write(`${line}\n`);
  process.exit(1);
};
const __dirname = dirname(fileURLToPath(import.meta.url));
dotenvConfig({ path: resolve(__dirname, "../../../../.env") });

const merchant = process.env.COMGATE_MERCHANT?.trim();
const secret = process.env.COMGATE_SECRET?.trim();
if (!merchant || !secret) fail("Set COMGATE_MERCHANT and COMGATE_SECRET in .env (Client Portal → Propojení obchodu).");

const provider = createComgateProvider({
  merchant: merchant ?? "",
  secret: secret ?? "",
  test: true,
  recurring: true,
  ...(process.env.COMGATE_BASE_URL?.trim() && { baseUrl: process.env.COMGATE_BASE_URL.trim() }),
});

const email = process.argv[2];
const orderId = `check-${randomUUID().slice(0, 8)}`;
try {
  const checkout = await provider.createCheckout({
    orderId,
    label: "Polyglot test",
    price: { amountMinor: 100, currency: PLAN_CURRENCY },
    returnUrl: "https://example.com/plan?charge=${id}",
    recurring: true,
    ...(email && { email }),
  });
  say(`created  ${checkout.chargeId}  (refId ${orderId}, 1.00 ${PLAN_CURRENCY}, test)`);
  say(`checkout ${checkout.redirectUrl}`);
  const state = await provider.fetchCharge(checkout.chargeId);
  say(`status   ${state.status}${state.price ? `  ${state.price.amountMinor} ${state.price.currency}` : ""}`);
  say("Mark it paid or cancelled in the Client Portal (Platby → Testovací = Ano) and run settle to see it land.");
} catch (error) {
  fail(`comgate check failed: ${error instanceof Error ? error.message : String(error)}`);
}
