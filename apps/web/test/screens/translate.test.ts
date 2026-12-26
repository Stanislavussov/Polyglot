/**
 * Spec — the translator: a word becomes a card, the card is saved, taken out, asked about and made again; the history
 * keeps it; the server's questions back are answered; the mentor and the grammar check share the box.
 */
import { expect, it } from "vitest";
import { fixtures } from "../../scripts/visual-audit/fixtures.mjs";
import { type Answers, expectStory, Late, OFFLINE, openScreen, Refusal, type Screen } from "./screen";

const BOX = "web.translate.placeholder";
const SEND = "web.translate.submit";
const dictionaries = { items: [{ id: 1, name: "Main", icon: null, isDefault: true, count: 5 }] };
const whole = fixtures(false, "en")["POST /translate"];
const card = (original: string, more = {}) => ({
  ...whole,
  original,
  sourceUsage: { ...whole.sourceUsage, headword: null },
  ...more,
});
const open = (answers: Answers = {}, address = "/", options = {}) =>
  openScreen("translate", address, { answers: { "GET /dictionaries": dictionaries, ...answers }, ...options });

async function send(screen: Screen, text: string): Promise<void> {
  await screen.type(BOX, text);
  await screen.press(SEND);
}
const onPhone = {
  before: () =>
    (window as unknown as { happyDOM: { setViewport: (size: object) => void } }).happyDOM.setViewport({
      width: 390,
      height: 844,
    }),
};

it("makes a card, saves it, takes it out and back", async () => {
  const screen = await open();
  await send(screen, "Schloss");
  await screen.press("web.translate.save");
  await screen.wait(3000);
  await screen.press("web.translate.removeFromDictionary");
  await screen.wait(3000);
  await screen.press("web.translate.save");
  await screen.wait(3000);
  screen.answer({ "DELETE /dictionary/1": OFFLINE });
  await screen.press("web.translate.removeFromDictionary");
  await screen.wait(8000);
  expectStory(screen);
});

it("saves to a chosen dictionary and says when the card is too old", async () => {
  const travel = { id: 2, name: "Travel", icon: "✈️", isDefault: false, count: 2 };
  const screen = await open({
    "GET /dictionaries": { items: [...dictionaries.items, travel] },
    "POST /translate/save": new Refusal(403),
  });
  await send(screen, "Schloss");
  await screen.press("web.translate.save");
  await screen.press("Travel");
  await screen.wait(8000);
  screen.answer({ "POST /translate/save": { entryId: 4 }, "POST /dictionary/4/dictionaries": travel });
  await screen.press("web.translate.translateAgain");
  await screen.press("web.translate.save");
  await screen.press("Travel");
  expectStory(screen);
});

it("keeps the word on screen until the next one has something to show, and can be stopped", async () => {
  const screen = await open();
  await send(screen, "Schloss");
  const late = new Late();
  screen.answer({ "POST /translate": late });
  await send(screen, "Burg");
  await screen.wait(4000);
  await screen.press("web.composer.stop");
  await screen.act("the answer comes after all", () => late.give(card("Burg")));
  screen.answer({ "POST /translate": new Late() });
  await screen.press(SEND);
  await screen.wait(95_000);
  expectStory(screen);
});

it("remembers the last words", async () => {
  const screen = await open({ "POST /translate": ({ text }: { text: string }) => card(text) });
  await send(screen, "eins");
  await send(screen, "zwei");
  await send(screen, "eins");
  await screen.press("zwei");
  await screen.press("web.translate.removeFromHistory(word=eins)");
  const late = new Late();
  screen.answer({ "POST /translate": late });
  await send(screen, "drei");
  await screen.press("zwei");
  await screen.act("the late answer", () => late.give(card("drei")));
  await screen.press("web.translate.clearHistory");
  expectStory(screen);
});

it("opens the history it kept, on a phone too", async () => {
  const kept = {
    "polyglot.translate.history": JSON.stringify([card("alt", { savedEntryId: 9 }), { broken: true }, card("neu")]),
  };
  const screen = await open({}, "/", { kept });
  await screen.press("alt", 0);
  await screen.press("web.translate.removeFromDictionary");
  expectStory(screen);
  const phone = await open({}, "/", { kept, ...onPhone });
  await phone.press("web.translate.recent");
  await phone.press("neu");
  await phone.wait(500);
  await send(phone, "Handy");
  expectStory(phone);
  expectStory(await open({}, "/", { kept: { "polyglot.translate.history": "{" } }));
});

it("asks which language it is", async () => {
  const screen = await open({
    "POST /translate": new Refusal(422, {
      code: "needs_language",
      text: "rad",
      kind: "ambiguous",
      languages: ["cs", "de"],
    }),
  });
  await send(screen, "rad");
  screen.answer({
    "POST /translate": new Refusal(422, { code: "needs_language", kind: "unrecognized", languages: ["cs"] }),
  });
  await screen.press("Deutsch");
  screen.answer({
    "POST /translate": new Refusal(422, { code: "add_language", lang: "fr", supported: true, text: "roue" }),
  });
  await screen.press("Čeština", 0);
  screen.answer({ "POST /translate": card("roue") });
  await screen.press("web.translate.translateOnce");
  expectStory(screen);
});

it("offers to add a language, or to pick one of the learner's own", async () => {
  const screen = await open({
    "POST /translate": new Refusal(422, { code: "add_language", lang: "fr", supported: true, text: "roue" }),
  });
  await send(screen, "roue");
  screen.answer({
    "POST /translate": new Refusal(422, { code: "add_language", lang: "la", supported: false, languages: ["de"] }),
  });
  await screen.press("web.translate.addAndTranslate");
  screen.answer({ "POST /translate": card("rota") });
  await screen.press("Deutsch");
  expectStory(screen);
});

it("asks which word was meant", async () => {
  const question = {
    code: "needs_clarification",
    message: "Which one?",
    sourceLang: "de",
    options: [
      { kind: "typo_correction", value: "Schloss", label: "Schloss", correctedText: "Schloss", langCode: "de" },
      { kind: "translate_as_written", value: "Schlos" },
      { kind: "sense", value: "castle", label: "building" },
      { kind: "source_language", value: "cs", label: "Czech", langCode: "cs" },
    ],
    languages: ["de", "cs"],
  };
  const refused = new Refusal(422, question);
  const screen = await open({ "POST /translate": refused });
  await send(screen, "Schlos");
  await screen.press("web.translate.asWritten");
  await screen.press("building");
  await screen.press("Čeština", 0);
  screen.answer({ "POST /translate": card("Schloss") });
  await screen.press("Schloss");
  expectStory(screen);
  const bare = await open({
    "POST /translate": new Refusal(422, { code: "needs_clarification", message: "Which?", languages: ["de"] }),
  });
  await send(bare, "x");
  bare.answer({ "POST /translate": new Refusal(422, { code: "needs_clarification" }) });
  await bare.press("Deutsch");
  expectStory(bare);
});

it("says what went wrong and keeps the card that was there", async () => {
  const screen = await open();
  await send(screen, "Schloss");
  const refusals: [number, object][] = [
    [422, { code: "max_languages", limit: 3 }],
    [422, { code: "rejected", reason: "digits" }],
    [422, { code: "rejected", reason: "tooLong", maxLength: 300 }],
    [422, { code: "rejected", reason: "odd" }],
    [422, { code: "no_languages" }],
    [504, { code: "timeout" }],
    [404, { code: "no_more_meanings" }],
    [500, {}],
    [403, { code: "feature_locked", feature: "clarification" }],
    [429, { code: "limit", reason: "daily_ceiling", resetAt: "2026-12-06T00:00:00Z" }],
  ];
  await screen.type(BOX, "again");
  for (const [status, body] of refusals) {
    screen.answer({ "POST /translate": new Refusal(status, body) });
    await screen.press(SEND);
    if (screen.has("dialog")) await screen.key("Escape");
    await screen.wait(500);
  }
  screen.answer({ "POST /translate": OFFLINE });
  await screen.press(SEND);
  expectStory(screen);
});

it("opens the parts of a card one by one", async () => {
  const screen = await open();
  await send(screen, "Schloss");
  screen.answer({ "POST /translate/details": new Refusal(504) });
  await screen.press("web.translate.aboutSource");
  screen.answer({ "POST /translate/details": new Refusal(403) });
  await screen.press("web.translate.aboutSource");
  await screen.press("web.translate.aboutSource");
  expectStory(screen);
  const again = await open();
  await send(again, "Schloss");
  await again.press("web.translate.searchSynonym(text=Köter)");
  await again.press("web.dictionary.details", 1);
  expectStory(again);
});

it("changes what a card shows", async () => {
  const screen = await open();
  await send(screen, "Schloss");
  await screen.press("web.template.customize");
  await screen.press("web.template.field.synonyms");
  await screen.press("web.template.field.alternatives");
  screen.answer({ "PUT /template": OFFLINE, "PATCH /template": OFFLINE });
  await screen.press("web.template.field.examples");
  await screen.press("web.translate.translateAgain");
  expectStory(screen);
});

it("goes on with the word: its story, the mentor, another meaning", async () => {
  const screen = await open();
  await send(screen, "Schloss");
  await screen.press("web.explore.word");
  await screen.press("web.explore.etymology");
  await screen.wait(300);
  await screen.press("web.explore.word");
  await screen.press("web.explore.clarify");
  await screen.wait(300);
  await screen.type("web.explore.clarifyPrompt", "a building");
  await screen.press("web.explore.clarifySubmit");
  await screen.press("web.explore.word");
  await screen.press("web.explore.mentor");
  await screen.wait(300);
  await screen.press("web.explore.explain");
  expectStory(screen);
});

it("translates what another page or app hands over", async () => {
  const screen = await open({}, "/?q=Haus");
  await screen.act("address", () => expect(window.location.search).toBe(""));
  expectStory(screen);
});

it("shows the word of the day and saves it", async () => {
  const screen = await open({ "POST /word-of-day/1/save": new Refusal(500) });
  await screen.press("web.wordOfDay.title");
  await screen.press("web.translate.save");
  screen.answer({ "POST /word-of-day/1/save": { entryId: 7 }, "POST /word-of-day/save": { entryId: 7 } });
  await screen.press("web.translate.save");
  if (screen.has("web.translate.removeFromDictionary")) await screen.press("web.translate.removeFromDictionary");
  await screen.press("web.translate.save");
  expectStory(screen);
  expectStory(await open({ "GET /word-of-day": OFFLINE }));
});

it("asks the mentor from the same box", async () => {
  const screen = await open();
  await screen.press("web.composer.mode");
  await screen.press("web.learn.mentor");
  await screen.wait(300);
  await screen.type("web.explore.questionPlaceholder", "Why der?");
  await screen.press("web.explore.send");
  screen.answer({ "POST /mentor/chat": new Refusal(429, { code: "mentor_limit", limit: 5 }) });
  await screen.type("web.explore.questionPlaceholder", "And das?");
  await screen.press("web.explore.send");
  screen.answer({ "POST /mentor/chat": new Refusal(403, { code: "feature_locked", feature: "mentor" }) });
  await screen.press("web.explore.send");
  await screen.key("Escape");
  await screen.wait(500);
  await screen.press("web.learn.mentor.newTopic");
  await screen.press("Why der?");
  await screen.press("web.learn.mentor.newTopic");
  await screen.press("web.learn.mentor.forgetTopic(topic=Why der?)");
  expectStory(screen);
});

it("checks grammar from the same box", async () => {
  const screen = await open();
  await screen.press("web.composer.mode");
  await screen.press("web.learn.grammar");
  await screen.wait(300);
  await screen.type("web.learn.grammar.placeholder", "Ich habe gegangen");
  await screen.press("web.learn.grammar");
  for (const [status, body] of [
    [429, { code: "grammar_limit", limit: 3 }],
    [429, { code: "grammar_limit", limit: 0 }],
    [429, { code: "limit", reason: "plan", resetAt: "2026-12-06T00:00:00Z" }],
    [413, { code: "too_long" }],
    [500, {}],
  ] as [number, object][]) {
    screen.answer({ "POST /grammar-check": new Refusal(status, body) });
    await screen.press("web.learn.grammar");
  }
  screen.answer({ "POST /grammar-check": { status: "unsupported_language", languages: ["de", "cs"] } });
  await screen.press("web.learn.grammar");
  expectStory(screen);
});
