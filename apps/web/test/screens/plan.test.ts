/**
 * Spec — plans: what each gives, buying one and coming back from the payment page, the renewal, a promo code, and the
 * table that a locked feature opens over any page.
 */
import { it } from "vitest";
import { fixtures } from "../../scripts/visual-audit/fixtures.mjs";
import { type Answers, expectStory, Late, OFFLINE, openScreen, Refusal } from "./screen";

const plain = fixtures(false, "en");
const plan = plain["GET /plan"];
const me = plain["GET /me"];
const open = (answers: Answers = {}, address = "/plan/") => openScreen("plan", address, { answers });
const current = (more = {}, page = {}) => ({ ...plan, ...page, current: { ...plan.current, ...more } });

it("shows the plans, and buys one", async () => {
  const late = new Late();
  const screen = await open({ "GET /plan": late, "POST /plan/checkout": new Refusal(500) });
  await screen.act("the plans come", () => late.give(plan));
  await screen.press("web.plan.buy(plan=Pro)");
  screen.answer({ "POST /plan/checkout": { url: "https://pay.test/1" } });
  await screen.press("web.plan.buy(plan=Pro)");
  expectStory(screen);
  expectStory(await open({ "GET /plan": OFFLINE }));
});

it("sells the first month at half price while the offer holds", async () => {
  const offer = {
    plan: "pro",
    label: "Pro",
    firstMonthCents: 500,
    fullPriceCents: 1000,
    endsAt: "2026-12-06T00:00:00Z",
    features: ["mentor"],
    renews: true,
  };
  const screen = await open({ "GET /plan": current({}, { offer }) });
  screen.answer({ "POST /plan/checkout": new Refusal(409, { code: "offer_ended" }), "GET /plan": plan });
  await screen.press("web.offer.buy(price=€5)");
  expectStory(screen);
});

it("words every kind of plan", async () => {
  const forever = [{ features: ["etymology"], limits: null, expiresAt: null }];
  expectStory(await open({ "GET /plan": current({ trial: true }, { personal: forever }) }));
  expectStory(await open({ "GET /plan": current({ renews: null }, { checkout: false, personal: [] }) }));
  expectStory(await open({ "GET /plan": current({ name: "free", label: "Free", periodEnd: null, renews: null }) }));
});

it("turns the renewal off, asks why, and turns it on again", async () => {
  const screen = await open({ "POST /plan/renewal": new Refusal(500) });
  await screen.press("web.plan.renewalTurnOff");
  await screen.press("web.plan.renewalTurnOff", 0);
  screen.answer({ "POST /plan/renewal": { renews: false } });
  await screen.press("web.plan.off.reason.rarelyUse");
  await screen.type("web.plan.off.comment", " Later ");
  await screen.press("web.plan.renewalTurnOff", 0);
  await screen.wait(3000);
  screen.answer({ "POST /plan/renewal": OFFLINE });
  await screen.press("web.plan.renewalTurnOn");
  screen.answer({ "POST /plan/renewal": { renews: true } });
  await screen.press("web.plan.renewalTurnOn");
  await screen.press("web.plan.renewalTurnOff");
  await screen.press("web.plan.off.keep");
  await screen.press("web.plan.renewalTurnOff");
  await screen.press("web.plan.renewalTurnOff", 0);
  await screen.wait(500);
  expectStory(screen);
});

it("settles a payment on the way back from the bank", async () => {
  const settled = "POST /plan/settle";
  for (const outcome of ["granted", "failed"]) {
    expectStory(await open({ [settled]: { outcome } }, "/plan/?charge=c1"));
  }
  const screen = await open({ [settled]: { outcome: "pending" } }, "/plan/?charge=c1");
  screen.answer({ [settled]: OFFLINE });
  await screen.wait(3000);
  screen.answer({ [settled]: { outcome: "granted" }, "GET /me": { ...me, plan: "pro", planLabel: "Pro" } });
  await screen.wait(3000);
  await screen.wait(6000);
  expectStory(screen);
});

it("opens a gift by its code", async () => {
  const promo = (answers: Answers, address = "/promo/?code=GIFT") => openScreen("promo", address, { answers });
  const screen = await promo({ "POST /promo/activate": OFFLINE });
  await screen.press("web.promo.activate");
  screen.answer({ "POST /promo/activate": plain["POST /promo/activate"] });
  await screen.press("web.promo.activate");
  expectStory(screen);
  const typed = await promo({ "POST /promo/check": { status: "unknown" } }, "/promo/");
  await typed.type("web.promo.field", "wrong");
  await typed.press("web.welcome.next");
  typed.answer({ "POST /promo/check": { status: "has_plan", plan: "Pro" } });
  await typed.press("web.welcome.next");
  typed.answer({ "POST /promo/check": OFFLINE });
  await typed.press("web.welcome.next");
  typed.answer({ "POST /promo/check": { status: "open", plan: "Plus", features: ["mentor"], days: null } });
  await typed.press("web.welcome.next");
  expectStory(typed);
  const [features, past, ahead] = [["mentor"], "2026-11-01T00:00:00Z", "2027-02-21T00:00:00Z"];
  for (const answer of [
    { status: "expired" },
    { status: "used_up" },
    { status: "included", features },
    { status: "already", features, expiresAt: past },
    { status: "already", features, plan: "Plus", expiresAt: ahead },
    { status: "granted", features, expiresAt: null },
  ])
    expectStory(await promo({ "POST /promo/check": answer }));
});

it("shows over the page which plans have what was locked", async () => {
  const locked = { ...me, access: { ...me.access, mentor: "locked", etymology: "locked" } };
  const address = "/settings/?feature=etymology";
  const screen = await openScreen("settings", address, { answers: { "GET /me": locked, "GET /plan": OFFLINE } });
  await screen.press("web.dictionary.close");
  await screen.wait(500);
  expectStory(screen);
  expectStory(await openScreen("settings", "/settings/?feature=translations", { answers: { "GET /me": locked } }));
  const free = {
    ...plan,
    plans: plan.plans.map((one: { name: string }) => ({ ...one, current: one.name === "free" })),
  };
  const answers = {
    "GET /me": locked,
    "GET /plan": { ...free, current: { ...plan.current, name: "free", features: [] } },
  };
  expectStory(await openScreen("settings", address, { answers }));
  const bought = await openScreen("settings", "/settings/", { answers });
  expectStory(bought);
  const late = new Late();
  const meanwhile = await openScreen("settings", address, {
    answers: { "GET /me": locked, "GET /plan": late },
  });
  meanwhile.answer({ "GET /me": me });
  await meanwhile.act("it was bought meanwhile", () =>
    late.give({ ...plan, current: { ...plan.current, features: ["mentor", "etymology"] } }),
  );
  await meanwhile.wait(500);
  expectStory(meanwhile);
});
