/**
 * Spec — "Radio intercept": find a voice on the dial, then put together what it said.
 * 1. A game is six different phrases of the level: what is due first, then what was never heard.
 * 2. Every wave needs the knob to be turned, stays on the dial and is heard from some way off.
 * 3. The tiles are all the words that were said and two that only sound like them; none of those is right.
 * 4. A wrong answer is told why: a word that was not said, a word missing, or the order.
 */
import { fullPhrase, phraseWords, RUN_LEVELS, type RunPhrase } from "@polyglot/core/run-phrases";
import phrasesJson from "@polyglot/core/run-phrases.json";
import { describe, expect, it } from "vitest";
import {
  DIAL,
  dealWaves,
  decoysFor,
  fitsRadio,
  judge,
  nearness,
  onDial,
  signalOf,
  stepAt,
  WAVES_PER_GAME,
  type Wave,
} from "./radio";
import { SOUND_ALIKES } from "./sound-alikes";

const phrases = phrasesJson as unknown as readonly RunPhrase[];
const ofLevel = (level: string) => phrases.filter((phrase) => phrase.level === level);

function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}
const GAMES = RUN_LEVELS.flatMap((level) =>
  [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => dealWaves(ofLevel(level), {}, 100, seeded(seed))),
);

describe("a game", () => {
  it("is six different phrases on every level, short enough to keep in the ear", () => {
    for (const waves of GAMES) {
      expect(new Set(waves.map(({ phrase }) => phrase.id)).size).toBe(WAVES_PER_GAME);
      for (const { words } of waves) expect(words.length >= 3 && words.length <= 9).toBe(true);
    }
  });

  it("brings back what is due, and leaves room for the new", () => {
    const [a, b, c, d, later] = ofLevel("A1")
      .filter(fitsRadio)
      .map(({ id }) => id) as [string, string, string, string, string];
    const due = Object.fromEntries([a, b, c, d].map((id, good) => [id, { good, due: 100 }]));
    const dealt = dealWaves(ofLevel("A1"), { ...due, [later]: { good: 1, due: 200 } }, 100, seeded(3));
    const ids = dealt.map(({ phrase }) => phrase.id);
    expect(ids).toEqual(expect.arrayContaining([a, b, c]));
    expect(ids).not.toContain(d);
    expect(ids).not.toContain(later);
  });

  it("puts every wave on the dial, away from where the hand has just been", () => {
    for (const waves of GAMES) {
      let hand: number = DIAL.middle;
      for (const { at } of waves) {
        expect(at > DIAL.low && at < DIAL.high).toBe(true);
        expect(nearness(hand, at)).toBe(0);
        hand = at;
      }
    }
  });
});

describe("the signal", () => {
  it("grows towards the wave", () => {
    expect([90, 98, 99.5, 99.9, 100, 100.2, 104].map((at) => signalOf(nearness(at, 100)))).toEqual([
      "noise",
      "someone",
      "close",
      "hold",
      "hold",
      "hold",
      "noise",
    ]);
  });
});

describe("the buttons", () => {
  it("bring any wave in from either end of the dial, in a dozen or two of presses", () => {
    for (const { at: wave } of GAMES.flat())
      for (const [start, way] of [
        [DIAL.low, 1],
        [DIAL.high, -1],
      ] as const) {
        let at: number = start;
        let presses = 0;
        while (signalOf(nearness(at, wave)) !== "hold") {
          at = onDial(at + way * stepAt(nearness(at, wave)));
          presses += 1;
          expect(presses).toBeLessThan(30);
        }
      }
  });
});

describe("the tiles", () => {
  it("hold every word that was said and two that were not", () => {
    for (const { tiles, words } of GAMES.flat()) {
      const said = tiles.filter(({ decoy }) => !decoy).map(({ text }) => text);
      expect(said.sort()).toEqual([...words].sort());
      const decoys = tiles.filter(({ decoy }) => decoy).map(({ text }) => text.toLowerCase());
      expect(decoys).toHaveLength(2);
      expect(words.filter((word) => decoys.includes(word.toLowerCase()))).toEqual([]);
      expect(new Set(decoys).size).toBe(2);
    }
  });

  it("find two such words for every phrase the game may deal", () => {
    const poor = phrases
      .filter(fitsRadio)
      .map(fullPhrase)
      .filter((text) => [1, 2, 3].some((seed) => decoysFor(phraseWords(text), seeded(seed)).length < 2));
    expect(poor).toEqual([]);
  });

  it("never offer words that sound the same", () => {
    const same = [
      ["sea", "see"],
      ["there", "their"],
      ["to", "two"],
      ["to", "too"],
      ["two", "too"],
      ["here", "hear"],
      ["your", "you're"],
      ["its", "it's"],
      ["week", "weak"],
      ["right", "write"],
      ["know", "no"],
      ["knew", "new"],
      ["one", "won"],
      ["son", "sun"],
      ["brake", "break"],
      ["whether", "weather"],
      ["wear", "where"],
      ["our", "hour"],
      ["steal", "steel"],
      ["for", "four"],
      ["eye", "i"],
      ["through", "threw"],
      ["passed", "past"],
      ["peace", "piece"],
      ["blue", "blew"],
      ["complement", "compliment"],
      ["principal", "principle"],
      ["discreet", "discrete"],
      ["by", "buy"],
      ["red", "read"],
      ["wait", "weight"],
      ["he'll", "heel"],
      ["then", "than"],
      ["accept", "except"],
      ["affect", "effect"],
      ["allusion", "illusion"],
      ["caught", "court"],
      ["i'll", "aisle"],
    ];
    const groups = SOUND_ALIKES.map((line) => line.toLowerCase().split(" "));
    expect(same.filter(([a = "", b = ""]) => groups.some((group) => group.includes(a) && group.includes(b)))).toEqual(
      [],
    );
  });
});

describe("the answer", () => {
  const wave = GAMES.flat().find(({ words }) => words.filter((word) => word === "the").length === 2) as Wave;
  const said = () => {
    const left = wave.tiles.filter(({ decoy }) => !decoy);
    return wave.words.map(
      (word) =>
        left.splice(
          left.findIndex(({ text }) => text === word),
          1,
        )[0] as (typeof left)[0],
    );
  };

  it("is right with the words in their order, whichever of two equal tiles was taken", () => {
    expect(judge(wave, said())).toBe("right");
    const swapped = said();
    const [first, second] = [wave.words.indexOf("the"), wave.words.lastIndexOf("the")];
    [swapped[first], swapped[second]] = [swapped[second] as (typeof swapped)[0], swapped[first] as (typeof swapped)[0]];
    expect(judge(wave, swapped)).toBe("right");
  });

  it("says what is wrong otherwise", () => {
    const decoy = wave.tiles.find((tile) => tile.decoy) as (typeof wave.tiles)[0];
    expect(judge(wave, [...said().slice(1), decoy])).toBe("decoy");
    expect(judge(wave, said().slice(1))).toBe("short");
    expect(judge(wave, said().reverse())).toBe("order");
  });
});
