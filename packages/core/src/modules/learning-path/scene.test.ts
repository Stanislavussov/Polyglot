/**
 * Spec — a skill played as a scene:
 * 1. The model gets the character, the three aims, both languages and what has been said; with nothing said it opens.
 * 2. An aim is done only when the words the model quotes were really said by the learner.
 * 3. A correction is shown only of words in the learner's last message, and never of accents, capitals or punctuation,
 *    nor for a shorter way to say what was already right.
 * 4. The model is told which aims were done earlier, even by a line it no longer sees.
 * 5. An empty reply is a failure, not a turn.
 *    The learner's topic colours the details and changes neither the situation nor the aims.
 * 6. A line in another language is not corrected: how to say it comes back as the first phrase to say.
 * 7. The character leaves the aims to the learner: told "ask their name", they must not have heard it already.
 * 8. The character is the person the learner reads about, in the learner's language too.
 * 9. With a shelf of things alike, what the learner told leaves only those it is true of: a value counts when its words were
 *    really said and it is one the shelf knows, the latest word on a trait wins. The aims about the thing are done only by
 *    the truth about the learner's own, and the model is not told which that is.
 */
import { describe, expect, it } from "vitest";
import type { GenerateObjectFn } from "../../ports/ai.port.js";
import { findSkill } from "./map/map.js";
import { buildScenePrompt, playScene, provenAims, type SceneInput, type SceneLine, type SceneTurn } from "./scene.js";

const found = findSkill("A1.3.1");
if (!found) throw new Error("no such skill");

const lines: SceneLine[] = [
  { role: "assistant", content: "Good evening! What would you like?" },
  { role: "user", content: "Hello! I want a soup and tea, please. Without nuts!" },
];
const input: SceneInput = { ...found, lang: "de", interfaceLang: "ru", lines };

const answers =
  (turn: SceneTurn, inOwnWords: string | null = null): GenerateObjectFn =>
  async (_prompt, schema) =>
    schema.parse({ ...turn, inOwnWords });
const turn: SceneTurn = {
  reply: " Gern! ",
  meaning: "Охотно!",
  aims: [null, null, null],
  better: null,
  hints: [],
  words: [],
};

describe("the prompt", () => {
  it("carries the character, the aims, the languages and the talk so far", () => {
    const prompt = buildScenePrompt(input);
    for (const part of [found.skill.partner, ...found.skill.text.en.aims, "German", "Russian", "A1", "Without nuts!"])
      expect(prompt).toContain(part);
    expect(prompt).not.toContain("open it with your first line");
    expect(buildScenePrompt({ ...input, lines: [] })).toContain("open it with your first line");
  });
});

it("leaves to the learner what they are to ask and suggest", () => {
  const prompt = buildScenePrompt(input);
  expect(prompt).toContain("Never do an open aim for the learner");
  expect(prompt).toContain("Never a question your lines have already answered");
});

it("does not take a shorter wording for a correction", () => {
  expect(buildScenePrompt(input)).toContain("a longer or a shorter way to say the same thing");
});

it("plays the person the learner reads about in their own language", () => {
  const { ru } = found.skill.text;
  expect(buildScenePrompt(input)).toContain("The learner reads it in Russian");
  expect(buildScenePrompt(input)).toContain(ru.scene);
  // German has no texts of its own: its reader sees the English ones, already in the prompt.
  for (const interfaceLang of ["en", "de"])
    expect(buildScenePrompt({ ...input, interfaceLang })).not.toContain("The learner reads it in");
});

it("takes the details from what the learner likes", () => {
  const prompt = buildScenePrompt({ ...input, topic: "chess" });
  expect(prompt).toContain("chess");
  expect(prompt).toContain("Never change the situation");
  expect(buildScenePrompt(input)).not.toContain("The learner is interested in");
});

describe("what was done earlier", () => {
  it("is told to the model by number", () => {
    const prompt = buildScenePrompt({ ...input, done: [true, false, true] });
    expect(prompt).toContain("Already done, whatever the lines below show: 1, 3. Still open: 2.");
    expect(buildScenePrompt({ ...input, done: [true, true, true] })).toContain("Still open: none.");
    expect(buildScenePrompt(input)).not.toContain("Already done");
  });
});

describe("an aim", () => {
  it("is done by the learner's own words, whatever their case and punctuation", () => {
    expect(provenAims(["i want a soup and tea please", "without nuts", null], lines)).toEqual([
      "i want a soup and tea please",
      "without nuts",
      null,
    ]);
  });

  it("is not done by words nobody said, by the character's or by a part of a word", () => {
    expect(provenAims(["The bill, please", "What would you like?", "out nuts"], lines)).toEqual([null, null, null]);
    expect(provenAims(["…", ""], lines)).toEqual([null, null, null]);
  });
});

describe("a turn", () => {
  it("shows a correction only of what the learner has just said", async () => {
    const better = { said: "a soup", say: "soup" };
    const play = (fix: SceneTurn["better"]) => playScene(input, answers({ ...turn, better: fix }), "model");
    expect(await play(better)).toMatchObject({ reply: "Gern!", better });
    expect((await play({ said: "an soup", say: "soup" })).better).toBeNull();
    expect((await play({ said: "tea", say: "tea" })).better).toBeNull();
    // Told to ignore them, the model still "mends" a capital, a full stop or an accent.
    expect((await play({ said: "tea", say: "Téa." })).better).toBeNull();
  });

  it("tells how to say what was said in another language", async () => {
    const said = "Как попросить счёт?";
    const asked = { ...input, lines: [...lines, { role: "user" as const, content: said }] };
    const hints = ["a", "b"].map((text) => ({ text, meaning: text }));
    const answer = { ...turn, hints, better: { said, say: "Die Rechnung, bitte." } };
    expect(await playScene(asked, answers(answer, "Die Rechnung, bitte."), "model")).toMatchObject({
      better: null,
      hints: [
        { text: "Die Rechnung, bitte.", meaning: said },
        { text: "a", meaning: "a" },
      ],
    });
  });

  it("keeps the correction when the model takes a line in the language for another one", async () => {
    const better = { said: "a soup", say: "soup" };
    const rewritten = "Hello! I want soup and tea, please. Without nuts!";
    expect(await playScene(input, answers({ ...turn, better }, rewritten), "model")).toMatchObject({
      better,
      hints: [],
    });
  });

  it("fails on an empty reply", async () => {
    await expect(playScene(input, answers({ ...turn, reply: " " }), "model")).rejects.toThrow("empty reply");
  });

  it("offers two phrases at most", async () => {
    const hints = ["a", "b", "c"].map((text) => ({ text, meaning: text }));
    expect((await playScene(input, answers({ ...turn, hints }), "model")).hints).toHaveLength(2);
  });
});

describe("a shelf of things alike", () => {
  const lost = findSkill("A1.2.2");
  if (!lost?.skill.shelf) throw new Error("no shelf");
  const { things } = lost.skill.shelf;
  const mine = things.findIndex(({ color, size, inside }) => `${color} ${size} ${inside}` === "blue small umbrella");
  const say = (...contents: string[]) => contents.map((content): SceneLine => ({ role: "user", content }));
  const play = async (
    lines: SceneLine[],
    told: { trait: "color" | "size" | "inside"; value: string; said: string }[],
    aims: (string | null)[] = [null, null, null],
  ) => {
    const model: GenerateObjectFn = async (_prompt, schema) => schema.parse({ ...turn, aims, told, inOwnWords: null });
    const { left, aims: got } = await playScene(
      { ...lost, lang: "cs", interfaceLang: "ru", lines, mine },
      model,
      "model",
    );
    return { left: left?.map((index) => Object.values(things[index] ?? {}).join(" ")), aims: got };
  };

  it("loses what the learner's words do not fit, until one is left", async () => {
    const color = { trait: "color", value: "blue", said: "modrý" } as const;
    const size = { trait: "size", value: "small", said: "malý" } as const;
    const inside = { trait: "inside", value: "umbrella", said: "deštník" } as const;
    expect((await play([], [])).left).toHaveLength(things.length);
    const lines = say("Je modrý.", "Je malý.", "Uvnitř je deštník.");
    expect(await play(lines.slice(0, 1), [color])).toMatchObject({ left: { length: 4 }, aims: [null, null, null] });
    expect(await play(lines.slice(0, 2), [color, size])).toEqual({
      left: ["blue small umbrella", "blue small book"],
      aims: [null, "modrý, malý", null],
    });
    expect(await play(lines, [color, size, inside])).toEqual({
      left: ["blue small umbrella"],
      aims: [null, "modrý, malý", "deštník"],
    });
  });

  it("does not take an aim for done when the thing told of is another one, until it is put right", async () => {
    const wrong = { trait: "color", value: "red", said: "červený" } as const;
    const right = { trait: "color", value: "blue", said: "modrý" } as const;
    const size = { trait: "size", value: "small", said: "malý" } as const;
    const lines = say("Je malý a červený.", "Ne, je modrý!");
    expect(await play(lines, [size, wrong], [null, "malý a červený", null])).toEqual({
      left: [],
      aims: [null, null, null],
    });
    expect((await play(lines, [size, wrong, right])).aims[1]).toBe("modrý, malý");
  });

  it("counts nothing the learner did not say and nothing the shelf does not know", async () => {
    const lines = say("Je zelený.");
    const told = [
      { trait: "color", value: "green", said: "zelený" },
      { trait: "size", value: "small", said: "malý" },
    ] as const;
    expect((await play(lines, [...told])).left).toHaveLength(things.length);
  });

  it("keeps from the model which one is the learner's, and plays without a shelf when the page has none", async () => {
    const at = { ...lost, lang: "cs", interfaceLang: "ru", lines: [] };
    expect(buildScenePrompt({ ...at, mine: 0 })).toBe(buildScenePrompt({ ...at, mine: 5 }));
    expect(buildScenePrompt({ ...at, mine: 0 })).toContain("blue, small, inside: umbrella");
    expect(buildScenePrompt(at)).not.toContain("umbrella");
    expect(await playScene(at, answers(turn), "model")).not.toHaveProperty("left");
  });
});
