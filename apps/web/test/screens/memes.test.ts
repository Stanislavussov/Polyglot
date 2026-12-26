/** Spec — "English in memes" as a learner has it: a picture described in English, what came back, and the next one. */
import { expect, it } from "vitest";
import { fixtures } from "../../scripts/visual-audit/fixtures.mjs";
import { type Answers, expectStory, Late, openScreen, Refusal, type Screen } from "./screen";

const open = async (answers: Answers = {}, kept = {}) => {
  const screen = await openScreen("memes", "/learn/memes/", { answers, kept });
  // At hand already: how long the list takes to load must not show in the times of a story.
  await import("@polyglot/core/memes");
  return screen;
};
const seen = () => JSON.parse(localStorage.getItem("polyglot.memes.seen") ?? "null");
const send = async (screen: Screen, text: string) => {
  await screen.type("web.memes.placeholder", text);
  await screen.press("web.explain.send");
};

it("describes, asks what one means, keeps the words and begins another round", async () => {
  const screen = await open();
  await send(screen, "Кот смотрит");
  await send(screen, "  The animal look tired  ");
  await screen.press("web.translate.save: fed up");
  await screen.press("web.memes.next");
  await screen.press("web.memes.meaning");
  await screen.press("web.memes.next");
  expect(seen()).toMatchSnapshot("seen in the middle");
  await send(screen, "It is late");
  await screen.press("web.memes.next");
  await screen.press("web.translate.save: exactly");
  await screen.press("web.memes.again");
  expectStory(screen);
  expect(seen()).toMatchSnapshot("seen");
});

it("says what went wrong and keeps the text", async () => {
  const screen = await open({
    "POST /games/memes/descriptions": new Refusal(500),
    "POST /games/memes/words": new Refusal(500),
  });
  await send(screen, "The animal looks tired");
  screen.answer({
    "POST /games/memes/descriptions": new Refusal(429, { code: "limit", resetAt: "2026-12-06T00:00:00Z" }),
  });
  await screen.press("web.explain.send");
  screen.answer({ "POST /games/memes/descriptions": fixtures(false, "en")["POST /games/memes/descriptions"] });
  await screen.press("web.explain.send");
  await screen.press("web.translate.save: fed up");
  screen.answer({ "POST /games/memes/words": new Refusal(429, { code: "limit", resetAt: "2026-12-06T00:00:00Z" }) });
  await screen.press("web.translate.save: exactly");
  expectStory(screen);
});

it("does not put an answer about a meme already left on the next one", async () => {
  const late = new Late();
  const screen = await open({ "POST /games/memes/descriptions": late });
  await send(screen, "The animal looks tired");
  // The button is off while an answer is awaited; the way on is another round of the page itself.
  await screen.act("the answer comes", () =>
    late.give(fixtures(false, "en")["POST /games/memes/descriptions"]({ description: "" })),
  );
  expectStory(screen);
});

it("is for who learns English", async () => {
  const settings = { ...fixtures(false, "en")["GET /settings"], learningLangs: ["de"] };
  expectStory(await open({ "GET /settings": settings }));
});
