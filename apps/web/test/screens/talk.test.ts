/**
 * Spec — talking to the tutor as a learner has it: what is chosen for the talk and kept, the call itself from the first
 * word to its review, and what is said when any of it cannot be had. When the tutor may speak and what a cough does has
 * tests of its own (`talk-call.test.ts`).
 */
import { expect, it } from "vitest";
import { fixtures } from "../../scripts/visual-audit/fixtures.mjs";
import { loud, refused, withEars } from "./microphone";
import { type Answers, expectStory, Lines, openScreen, putAway, Refusal, type Screen, soundOver } from "./screen";

const plain = fixtures(false, "en");
const history = plain["GET /conversations"];
const review = { ...plain["POST /lessons/l9/end"], id: "s1", topic: "travel" };

const open = (answers: Answers = {}, { ears = {}, address = "/learn/talk/", kept = {} } = {}) =>
  openScreen("talk", address, {
    answers: { "GET /conversation/a": { ...review, id: "a" }, "POST /conversation/s1/end": review, ...answers },
    kept,
    before: () => withEars(ears),
  });

const session = { type: "session", id: "s1", lang: "de", topic: null, voice: "sarah", remainingSec: 600 };
const say = (turnId: number, text: string) => ({ type: "say", turnId, text, audio: "AQID" });
const done = { type: "done", remainingSec: 500, wrapUp: false };

/** Speaks, falls silent, and the part goes to the server. */
const speak = (screen: Screen, ms = 1000) =>
  screen.act("speaks", async () => {
    const { vi } = await import("vitest");
    loud.microphone = 0.05;
    await vi.advanceTimersByTimeAsync(ms);
    loud.microphone = 0;
    await vi.advanceTimersByTimeAsync(800);
  });
/** A call past the tutor's greeting, with the learner to speak. */
async function begin(answers: Answers = {}, ears = {}) {
  const greeting = new Lines();
  const screen = await open({ "POST /conversation": greeting, ...answers }, { ears });
  await screen.press("web.talk.start");
  await screen.act("the tutor greets", () => greeting.give(session, say(1, "Hallo!"), say(1, "Wie geht's?"), done));
  greeting.end();
  await screen.act("the first sentence is over", soundOver);
  await screen.act("the greeting is over", soundOver);
  return screen;
}
const space = (type: string) => () =>
  document.body.dispatchEvent(new KeyboardEvent(type, { code: "Space", bubbles: true, cancelable: true }));

it("keeps the scene, the tone and the voice that were chosen", async () => {
  const screen = await open({ "GET /conversation/voices/laura/sample": new Blob(["laura"]) });
  await screen.press("web.talk.settings");
  await screen.press("web.talk.scene.travel");
  await screen.press("web.talk.tone.funny");
  await screen.press("Laura");
  await screen.press("web.talk.voiceListen(name=Laura)");
  await screen.press("web.talk.voiceListen(name=Laura)");
  await screen.press("web.talk.voiceListen(name=Sarah)");
  await screen.press("web.talk.showMistakes");
  await screen.type("web.talk.toneOwn", "like a pirate");
  await screen.press("web.talk.scene.travel");
  expectStory(screen);
  const kept = Object.fromEntries(Object.entries(localStorage).filter(([key]) => key.startsWith("talk.")));
  expect(kept).toEqual({ "talk.voice": "laura", "talk.tone": "like a pirate", "talk.liveMistakes": "0" });
  const call = new Lines();
  const next = await open({ "POST /conversation": call }, { kept });
  await next.press("web.talk.start");
  expectStory(next);
});

it("talks: the tutor greets, the learner answers, and the review comes at the end", async () => {
  const [first, second] = [new Lines(), new Lines()];
  const screen = await begin({ "POST /conversation/s1/turn": first });
  await speak(screen);
  await screen.act("the tutor waits for more", () =>
    first.give({ type: "heard", turnId: 2, text: "Ich habe" }, { type: "wait", reason: "trailing_connector" }),
  );
  first.end();
  screen.answer({ "POST /conversation/s1/turn": second });
  await speak(screen);
  const mistake = {
    id: 5,
    fragment: "habe",
    correction: "bin",
    category: "tense",
    explanation: "why",
    example: "Ich bin",
  };
  await screen.act("the tutor answers", () =>
    second.give(
      { type: "heard", turnId: 2, text: "Ich habe gegangen." },
      say(3, "Wohin?"),
      { type: "mistakes", turnId: 2, items: [mistake] },
      done,
    ),
  );
  second.end();
  await screen.wait(1000);
  await screen.act("the answer is over", soundOver);
  await screen.press("web.talk.end");
  await screen.press("web.talk.review.again");
  expectStory(screen);
});

it("ends by itself when the tutor says goodbye", async () => {
  const goodbye = new Lines();
  const screen = await begin({ "POST /conversation/s1/turn": goodbye });
  await speak(screen);
  await screen.act("the tutor says goodbye", () =>
    goodbye.give({ type: "heard", turnId: 2, text: "Ja" }, say(3, "Tschüss!"), { ...done, wrapUp: true }),
  );
  await screen.wait(1000);
  await screen.act("the goodbye is over", soundOver);
  expectStory(screen);
});

it("is held to talk, with the button and with the space bar", async () => {
  const reply = new Lines();
  const screen = await begin({ "POST /conversation/s1/turn": reply });
  await screen.press("web.talk.pushToTalk");
  await screen.act("holds the space bar", space("keydown"));
  await screen.wait(1000);
  await screen.act("lets it go", space("keyup"));
  await screen.act("the tutor answers", () =>
    reply.give({ type: "heard", turnId: 2, text: "Ja" }, say(3, "Gut!"), done),
  );
  const button = () => document.querySelector<HTMLElement>('button[aria-pressed="false"]') ?? document.body;
  await screen.act("presses the button over the tutor", () => button().dispatchEvent(new Event("pointerdown")));
  await screen.wait(200);
  expectStory(screen);
});

it("says that it is done with the space bar, and asks for help after a long silence", async () => {
  const waits = new Lines();
  const [help, reply] = [new Lines(), new Lines()];
  const screen = await begin({
    "POST /conversation/s1/turn": waits,
    "POST /conversation/s1/help": help,
    "POST /conversation/s1/reply": reply,
  });
  await speak(screen);
  await screen.act("the tutor waits", () =>
    waits.give({ type: "heard", turnId: 2, text: "Ich" }, { type: "wait", reason: "trailing_connector" }),
  );
  waits.end();
  await screen.wait(8100);
  await screen.act("the tutor helps", () => help.give(say(3, "Du kannst sagen: gehen"), done));
  help.end();
  await screen.act("the help is over", soundOver);
  await screen.act("presses the space bar", space("keydown"));
  expectStory(screen);
});

it("goes on after a failure, and tells the learner when the review could not be written", async () => {
  const [broken, reply] = [new Lines(), new Lines()];
  const screen = await begin({
    "POST /conversation/s1/turn": broken,
    "POST /conversation/s1/reply": reply,
    "POST /conversation/s1/end": new Refusal(500),
  });
  await speak(screen);
  await screen.act("it breaks", () => broken.give({ type: "error", code: "talk_failed" }));
  broken.end();
  await screen.press("web.talk.retry");
  await screen.act("nothing to answer", () => reply.give({ type: "error", code: "nothing_to_answer" }));
  reply.end();
  await screen.press("web.talk.end");
  await screen.press("web.talk.history");
  expectStory(screen);
});

it("says why a call did not begin", async () => {
  for (const code of ["talk_limit", "no_language", "something_new"]) {
    const screen = await open({ "POST /conversation": new Refusal(403, { code }) });
    await screen.press("web.talk.start");
    await screen.press("web.talk.back");
    expectStory(screen);
  }
  const deaf = await open({}, { ears: { microphone: refused("NotAllowedError") } });
  await deaf.press("web.talk.start");
  expectStory(deaf);
});

it("lets the microphone go when nobody talks, and ends a call that was left", async () => {
  const screen = await begin();
  await screen.act("puts the page away", () => putAway(true));
  await screen.act("comes back", () => putAway(false));
  await screen.press("web.talk.end");
  await screen.act("puts the page away", () => putAway(true));
  expectStory(screen);
});

it("opens the review of an earlier talk, also by its link", async () => {
  const screen = await open({ "GET /conversation/b": new Refusal(500) });
  await screen.press("web.talk.historyMistakes(count=3)");
  await screen.press("web.talk.review.again");
  await screen.press("Dec 7", 0);
  expectStory(screen);
  expectStory(await open({}, { address: "/learn/talk/?session=a" }));
});

it("tells of a used up month, of a list that cannot be read, and leads away who has no talks", async () => {
  expectStory(await open({ "GET /conversations": { ...history, limited: true, items: [], voices: ["sarah"] } }));
  expectStory(await open({ "GET /conversations": new Refusal(500) }));
  expectStory(await open({ "GET /conversations": new Refusal(403, { code: "feature_locked" }) }));
});
