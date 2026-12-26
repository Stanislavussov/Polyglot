import { describe, expect, it, vi } from "vitest";
import { comgateFromEnv, createComgateProvider } from "./comgate.js";

function fakeFetch(replies: Record<string, object>) {
  return vi.fn(async (url: string | URL | Request, _init?: RequestInit) => {
    const path = String(url).replace("https://payments.comgate.cz/v2.0", "");
    const body = replies[path];
    if (!body) throw new Error(`unexpected ${path}`);
    return new Response(JSON.stringify(body), { status: 200 });
  });
}

const CONFIG = { merchant: "123", secret: "s3cret", test: true, recurring: true };
const ORDER = { orderId: "u7-1", label: "Polyglot Plus monthly", price: { amountMinor: 500, currency: "USD" } };

describe("comgate provider", () => {
  it("opens a recurring checkout with the order's price and returns Comgate's redirect", async () => {
    const http = fakeFetch({ "/payment.json": { code: 0, transId: "AB12", redirect: "https://pay/AB12" } });
    const provider = createComgateProvider({ ...CONFIG, fetch: http });

    const checkout = await provider.createCheckout({ ...ORDER, returnUrl: "https://learn.test/plan", recurring: true });

    expect(checkout).toEqual({ chargeId: "AB12", redirectUrl: "https://pay/AB12" });
    const [, init] = http.mock.calls[0] ?? [];
    expect(JSON.parse(String(init?.body))).toMatchObject({
      price: 500,
      curr: "USD",
      label: "Polyglot Plus mo",
      refId: "u7-1",
      initRecurring: true,
      test: true,
      url_paid: "https://learn.test/plan",
    });
    expect(new Headers(init?.headers).get("authorization")).toBe(`Basic ${btoa("123:s3cret")}`);
  });

  it("opens the checkout page in the learner's language, English when Comgate has none for it", async () => {
    const http = fakeFetch({ "/payment.json": { code: 0, transId: "AB12", redirect: "https://pay/AB12" } });
    const provider = createComgateProvider({ ...CONFIG, fetch: http });
    const langOf = async (lang?: string) => {
      await provider.createCheckout({ ...ORDER, returnUrl: "https://learn.test/plan", recurring: false, lang });
      return JSON.parse(String(http.mock.calls.at(-1)?.[1]?.body)).lang;
    };

    expect(await langOf("uk")).toBe("uk");
    expect(await langOf("kk")).toBe("en");
    expect(await langOf(undefined)).toBe("en");
  });

  it("reads PAID with the charged amount, and CANCELLED as failed", async () => {
    const http = fakeFetch({
      "/payment/transId/P1.json": { code: 0, status: "PAID", price: "500", curr: "USD" },
      "/payment/transId/C1.json": { code: 0, status: "CANCELLED", price: "500", curr: "USD" },
    });
    const provider = createComgateProvider({ ...CONFIG, fetch: http });

    expect(await provider.fetchCharge("P1")).toEqual({
      status: "paid",
      price: { amountMinor: 500, currency: "USD" },
    });
    expect((await provider.fetchCharge("C1")).status).toBe("failed");
  });

  it.each([1317, 1318, 1319, 1500])("reads code %i on a renewal as a refused card", async (code) => {
    const http = fakeFetch({ "/recurring.json": { code, message: "refused" } });
    const provider = createComgateProvider({ ...CONFIG, fetch: http });

    expect(await provider.chargeRenewal("AB12", ORDER)).toBeNull();
  });

  it.each([
    ["a database error", { code: 1200 }],
    ["recurring switched off for the shop", { code: 1316 }],
    ["a bad request", { code: 1400 }],
    ["a reply without a code", { message: "Service unavailable" }],
    ["an accepted charge without an id", { code: 0 }],
  ])("throws on %s, so a fault never ends a plan", async (_case, reply) => {
    const provider = createComgateProvider({ ...CONFIG, fetch: fakeFetch({ "/recurring.json": reply }) });

    await expect(provider.chargeRenewal("AB12", ORDER)).rejects.toThrow("comgate /recurring.json");
  });

  it("rethrows a network failure on renewal, so the sweep never expires a payer over an outage", async () => {
    const provider = createComgateProvider({
      ...CONFIG,
      fetch: vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    });

    await expect(provider.chargeRenewal("AB12", ORDER)).rejects.toThrow("fetch failed");
  });

  it("returns the id of an accepted renewal and leaves its state to the status call", async () => {
    const http = fakeFetch({
      "/recurring.json": { code: 0, transId: "R2" },
      "/payment/transId/R2.json": { code: 0, status: "PAID", price: "500", curr: "USD", refId: "u7-1" },
    });
    const provider = createComgateProvider({ ...CONFIG, fetch: http });

    expect(await provider.chargeRenewal("AB12", ORDER)).toEqual({ chargeId: "R2" });
    expect(await provider.fetchCharge("R2")).toEqual({
      status: "paid",
      price: { amountMinor: 500, currency: "USD" },
      orderId: "u7-1",
    });
  });

  it("offers no renewal while recurring payments are not enabled for the shop", async () => {
    const provider = createComgateProvider({ ...CONFIG, recurring: false, fetch: fakeFetch({}) });
    expect(await provider.chargeRenewal("AB12", ORDER)).toBeNull();
  });

  it("reads the payer's address from the payment, and nothing from an empty one", async () => {
    const http = fakeFetch({
      "/payment/transId/P1.json": { code: 0, status: "PAID", email: "payer@example.com" },
      "/payment/transId/P2.json": { code: 0, status: "PAID", email: "" },
    });
    const provider = createComgateProvider({ ...CONFIG, fetch: http });

    expect((await provider.fetchCharge("P1")).email).toBe("payer@example.com");
    expect(await provider.fetchCharge("P2")).not.toHaveProperty("email");
  });

  it("returns a whole charge, and throws when the gateway does not accept it", async () => {
    const accepted = vi.fn(async () => new Response(null, { status: 204 }));
    await createComgateProvider({ ...CONFIG, fetch: accepted }).refund("P1", { amountMinor: 500, currency: "EUR" });
    const [url, request] = accepted.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/refund.json");
    expect(JSON.parse(String(request.body))).toMatchObject({ transId: "P1", amount: 500 });

    const refused = createComgateProvider({ ...CONFIG, fetch: fakeFetch({ "/refund.json": { code: 1399 } }) });
    await expect(refused.refund("P1", { amountMinor: 500, currency: "EUR" })).rejects.toThrow("comgate /refund.json");
  });

  it("stays off without credentials", () => {
    expect(comgateFromEnv({})).toBeNull();
    expect(comgateFromEnv({ COMGATE_MERCHANT: "1", COMGATE_SECRET: "x" })?.name).toBe("comgate");
  });
});
