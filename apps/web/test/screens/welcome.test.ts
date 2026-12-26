/**
 * Spec — the first steps: languages, level, then a few words to try on the translator's own card.
 */
import { it } from "vitest";
import { fixtures } from "../../scripts/visual-audit/fixtures.mjs";
import { type Answers, expectStory, Late, openScreen, Refusal } from "./screen";

const plain = fixtures(false, "en");
const card = (original: string, more = {}) => ({
  ...plain["POST /translate"],
  original,
  sourceUsage: { ...plain["POST /translate"].sourceUsage, headword: null },
  ...more,
});
const onboarding = (step: number, more = {}) => ({
  onboarded: false,
  step,
  hookWords: { de: ["Hund", "Katze"], cs: ["pes"] },
  demoCards: [card("Hund")],
  ...more,
});
const open = (answers: Answers = {}) =>
  openScreen("welcome", "/welcome/", {
    answers: { "POST /onboarding/step": {}, "GET /onboarding": onboarding(1), ...answers },
  });

it("goes from the native language to the demo", async () => {
  const screen = await open();
  await screen.press("English", 0);
  await screen.press("Čeština", 0);
  await screen.press("web.welcome.next");
  await screen.press("web.welcome.next");
  await screen.press("web.welcome.back");
  await screen.press("web.welcome.next");
  await screen.press("web.welcome.finish");
  expectStory(screen);
});

it("lets a newcomer try words on the real card", async () => {
  const screen = await open({
    "GET /onboarding": onboarding(3),
    "POST /translate": ({ text }: { text: string }) => card(text),
  });
  await screen.press("web.translate.save");
  await screen.press("Travel");
  await screen.press("Katze");
  await screen.press("Hund");
  await screen.press("web.translate.aboutSource");
  await screen.press("web.translate.aboutSource");
  await screen.press("web.translate.removeFromDictionary");
  const late = new Late();
  screen.answer({ "POST /translate": late });
  await screen.press("pes");
  await screen.press("Hund");
  await screen.act("the late answer", () => late.give(card("pes")));
  screen.answer({ "POST /translate": new Refusal(504, { code: "timeout" }) });
  await screen.press("pes");
  screen.answer({ "POST /translate": new Refusal(403, { code: "feature_locked", feature: "clarification" }) });
  await screen.press("pes");
  await screen.key("Escape");
  await screen.wait(500);
  screen.answer({ "POST /translate": card("Köter") });
  await screen.press("web.translate.searchSynonym(text=Köter)");
  await screen.press("web.template.customize");
  await screen.press("web.template.field.synonyms");
  expectStory(screen);
});
