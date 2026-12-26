/**
 * Spec — a child alone with the phone:
 *
 * 1. The lesson starts only with its recordings loaded; without them it says so instead of playing in silence.
 * 2. A new card is heard twice, with time to say it along between, and can be turned only then; tapping its picture says
 *    the word again.
 * 2a. Nothing hurries a beginner: pictures are looked at before anybody speaks, a tap counts once the word was heard, a
 *    word to find is said twice, and the next question waits until the joy is over. Later levels go faster.
 * 3. A wrong tap costs nothing: what was tapped is named and taken out of the question, then it is asked again.
 * 4. When one picture is left it is pointed out, so every question ends with the right answer; a child who does nothing
 *    is asked again and helped too. A missed thing comes back later in the same lesson.
 * 5. A sentence is built from left to right and then said whole.
 * 5a. A right answer is celebrated: first the word alone, then praise with a silly noise behind it, another each time.
 * 6. A finished lesson gives a sticker and is kept, with what went well and what was missed.
 * 6a. A lesson left halfway, or lost with the browser, goes on the same day at the step it stopped at. On another day it
 *    begins anew, but what it showed is asked for, not shown again.
 * 6b. After the third lesson of a day the monster falls asleep; one more is possible, and the next day it is awake.
 * 7. Pairs: two alike stay open, two different ones turn back, and after two misses the right card is pointed out.
 * 8. Every question is heard, a written word too: nobody is asked to read what they were never told. Letters are put in order, a wrong one
 *    costs nothing and after two misses the next one is pointed out. Nobody is asked their age:
 *    lessons without a miss lead from pictures to written words and then to spelling, on the same way.
 * 8a. The monster explains and praises in the child's own language, always apart from the English. A beginner hears
 *    what to do before every new question, later once a visit; both again when stuck. The parent's pick wins over the
 *    parent's own language, that over the site's, and the device's comes last.
 * 8b. Music plays behind a lesson if the parent wants it, a new tune each time, quieter while somebody speaks. It stops when
 *    nobody answers and when the monster sleeps.
 * 9. Leaving silences the monster, and nothing goes on behind the grown-up's page, nor while the page is put away.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clientOf, keptIn } from "../../test/client-of";
import { KIDS_LEVELS } from "../lib/kids-lesson";
import { KIDS_PRAISE } from "../lib/kids-lines";
import { dayOf } from "../lib/kids-memory";
import type { KidsMusic, KidsVoice } from "./game-ports";
import { createKidsGame, type KidsGame } from "./kids-game";
import { type KidsProgress, loadKids, loadKidsVoiceLang, saveKids, saveKidsVoiceLang } from "./kids-store";
import type { DeviceStorage } from "./ports";

const CLIP_MS = 500;
let storage: DeviceStorage;
const visits: KidsGame[] = [];
/** The page goes behind another one, or comes back. */
let show: (here: boolean) => void;
let said: string[] = [];
let noises: string[] = [];
/** What plays behind now, and every tune so far. */
let band: { tune: string | null; ducked: boolean; tunes: string[] };

function visit(over: Partial<KidsVoice> = {}) {
  const voice: KidsVoice = {
    unlock: () => undefined,
    load: async () => undefined,
    say: (clips) => {
      said.push(...clips);
      return new Promise((resolve) => setTimeout(resolve, CLIP_MS));
    },
    cheer: (clip) => void noises.push(`${clip} after ${said.at(-1)}`),
    stop: vi.fn(),
    ...over,
  };
  const music: KidsMusic = {
    unlock: () => undefined,
    play: (tune) => {
      if (band.tune !== tune) band.tunes.push(tune);
      band.tune = tune;
    },
    duck: (on) => {
      band.ducked = on;
    },
    stop: () => {
      band.tune = null;
    },
  };
  const client = clientOf({
    storage,
    kidsSounds: { voice: () => voice, music: () => music },
    texts: { english: {}, load: async () => ({}), speaks: () => undefined, ofDevice: () => "en-US" },
    presence: {
      here: () => true,
      follow: (listener: typeof show) => {
        show = listener;
        return () => undefined;
      },
      onReturn: () => () => undefined,
    },
    requests: { send: async () => null },
  });
  const game = client.open(createKidsGame);
  visits.push(game);
  return { game, voice };
}
const settle = () => vi.advanceTimersByTimeAsync(CLIP_MS * 14);

async function toQuestion(game: KidsGame) {
  while (game.step()?.type === "meet") {
    game.next();
    await settle();
  }
}
async function playPairs(game: KidsGame) {
  const now = game.step();
  if (now?.type !== "pairs") return;
  for (const id of new Set(now.cards)) {
    for (const [at, card] of now.cards.entries()) {
      if (card !== id) continue;
      void game.turn(at);
      await settle();
    }
  }
}
async function finish(game: KidsGame) {
  while (game.get().phase === "lesson") {
    if (game.step()?.type === "meet") game.next();
    else if (game.step()?.type === "pairs") await playPairs(game);
    else void game.tap(game.answer() as string);
    await settle();
  }
}
const place = (over: Partial<KidsProgress> = {}): KidsProgress => ({
  done: 0,
  next: 0,
  lastDay: null,
  today: 0,
  knowledge: {},
  unfinished: null,
  level: "pictures",
  pull: 0,
  ...over,
});
async function started(done = 0) {
  saveKids(storage, place({ next: done, done }));
  const { game, voice } = visit();
  void game.start();
  await settle();
  return { game, voice };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 24, 12));
  band = { tune: null, ducked: false, tunes: [] };
  said = [];
  noises = [];
  storage = keptIn(new Map());
});
afterEach(() => {
  for (const game of visits.splice(0)) game.stop();
  vi.useRealTimers();
});

describe("kids mode", () => {
  it("does not start without its recordings", async () => {
    const { game } = visit({ load: () => Promise.reject(new Error("offline")) });
    await game.start();
    expect(game.get().phase).toBe("failed");
  });

  it("turns a card only after it was heard", async () => {
    saveKids(storage, place());
    const { game } = visit();
    void game.start();
    await vi.advanceTimersByTimeAsync(CLIP_MS * 7);
    expect(said.at(-1)).toBe("cat");
    expect(game.step()).toEqual({ type: "meet", item: "cat" });
    game.next();
    expect(game.get().index).toBe(0);
    await settle();
    game.next();
    expect(game.get().index).toBe(1);
  });

  it("names a wrong tap, asks again and stays on the question", async () => {
    const { game } = await started();
    await toQuestion(game);
    const right = game.answer() as string;
    const other = game.options().find((id) => id !== right) as string;
    const at = game.get().index;
    said = [];
    void game.tap(other);
    expect(game.get().wrong).toBe(other);
    await settle();
    expect(said).toEqual([other, "en/oops", right]);
    expect(game.get().index).toBe(at);
    expect(game.get().wrong).toBeNull();
    // Two pictures in the first question: the one left is pointed out, the other cannot be tapped again.
    expect(game.hint()).toBe(right);
    said = [];
    void game.tap(other);
    expect(said).toEqual([]);
  });

  it("asks a missed thing once more in the same lesson", async () => {
    const { game } = await started();
    await toQuestion(game);
    const right = game.answer() as string;
    const before = game.get().steps.length;
    void game.tap(game.options().find((id) => id !== right) as string);
    await settle();
    expect(game.get().steps).toHaveLength(before + 1);
  });

  it("turns two different cards back, then points at the pair", async () => {
    const { game } = await started();
    while (game.step()?.type !== "pairs") {
      if (game.step()?.type === "meet") game.next();
      else void game.tap(game.answer() as string);
      await settle();
    }
    const now = game.step();
    if (now?.type !== "pairs") throw new Error("pairs were expected");
    const { cards } = now;
    const other = cards.findIndex((id) => id !== cards[0]);
    for (let miss = 0; miss < 2; miss += 1) {
      void game.turn(0);
      await settle();
      expect(game.get().open).toEqual([0]);
      void game.turn(other);
      expect(band.ducked).toBe(true);
      await settle();
      expect(game.get().open).toEqual([]);
    }
    void game.turn(0);
    await settle();
    expect(cards[game.cardHint() as number]).toBe(cards[0]);
    expect(game.cardHint()).not.toBe(0);
    void game.turn(game.cardHint() as number);
    await settle();
    expect(game.get().matched).toHaveLength(2);
    expect(game.cardHint()).toBeNull();
  });

  it("asks a silent child again, helps, and then waits quietly", async () => {
    const { game } = await started();
    await toQuestion(game);
    const right = game.answer();
    said = [];
    await vi.advanceTimersByTimeAsync(120_000);
    expect(said.filter((clip) => clip === right).length).toBeGreaterThanOrEqual(3);
    expect(said.filter((clip) => clip.includes("/"))).toEqual(["en/find"]);
    expect(game.hint()).toBe(right);
  });

  it("builds a sentence from left to right and says it whole", async () => {
    const { game } = await started(4);
    const now = game.step();
    if (now?.type !== "build") throw new Error("a sentence was expected");
    expect(said.at(-1)).toBe(now.sentence.id);
    void game.tap(now.sentence.slots[0]);
    await settle();
    expect(game.get().slot).toBe(1);
    expect(game.answer()).toBe(now.sentence.slots[1]);
    said = [];
    void game.tap(now.sentence.slots[1]);
    await settle();
    expect(said.slice(0, 2)).toEqual([now.sentence.slots[1], now.sentence.id]);
    expect(game.get().index).toBe(1);
  });

  it("gives a sticker, keeps the lesson and goes on to the next one", async () => {
    const { game } = await started();
    await finish(game);
    expect(game.get().phase).toBe("won");
    expect(game.sticker()).toBe("unicorn");
    const day = dayOf(new Date());
    const good = { good: 1, due: day + 1 };
    const knowledge = { cat: good, dog: good, fish: good };
    expect(loadKids(storage)).toEqual(place({ done: 1, next: 1, lastDay: day, today: 1, knowledge, pull: 1 }));
    void game.start();
    await settle();
    expect(game.get().steps).toContainEqual({ type: "meet", item: "apple" });
  });

  it("goes on where it was left the same day, without a word about leaving", async () => {
    const { game } = await started();
    await toQuestion(game);
    const right = game.answer() as string;
    void game.tap(game.options().find((id) => id !== right) as string);
    await settle();
    const { index: at } = game.get();
    const { steps } = game.get();
    // No leave(): the browser was simply closed.
    const { game: later } = visit();
    void later.start();
    await settle();
    expect(later.get().index).toBe(at);
    expect(later.get().steps).toEqual(steps);
    await finish(later);
    expect(loadKids(storage)).toMatchObject({ done: 1, next: 1, unfinished: null });
    expect(loadKids(storage).knowledge[right]?.good).toBe(0);
  });

  it("asks the next day for what half a lesson showed, instead of showing it again", async () => {
    const { game } = await started();
    await toQuestion(game);
    const shown = game
      .get()
      .steps.slice(0, game.get().index)
      .flatMap((s) => (s.type === "meet" ? [s.item] : []));
    expect(shown.length).toBeGreaterThan(0);
    game.leave();
    vi.setSystemTime(new Date(2026, 11, 25, 12));
    void game.start();
    await settle();
    const met = game.get().steps.flatMap((s) => (s.type === "meet" ? [s.item] : []));
    expect(met.length).toBeGreaterThan(0);
    for (const id of shown) expect(met).not.toContain(id);
  });

  it("puts the monster to sleep after three lessons, wakes it for one more and is awake the next day", async () => {
    const { game } = await started();
    for (const asleep of [false, false, true, true]) {
      if (game.get().phase === "won") void game.start();
      await settle();
      expect(game.get().sleepy).toBe(false);
      await finish(game);
      expect(said.at(-1)).toBe(asleep ? "en/bye" : "en/you-did-it");
      expect(game.get().sleepy).toBe(asleep);
      expect(band.tune === null).toBe(asleep);
      expect(noises.at(-1)).toMatch(asleep ? /^goodnight/ : /^fanfare/);
    }
    expect(loadKids(storage)).toMatchObject({ done: 4, today: 4 });
    vi.setSystemTime(new Date(2026, 11, 25, 12));
    void game.start();
    await settle();
    await finish(game);
    expect(game.get().sleepy).toBe(false);
  });

  it("plays another tune each lesson, quieter under the voice, and none to an empty room", async () => {
    const { game } = await started();
    expect(band.tune).toBe("bounce");
    await toQuestion(game);
    game.repeat();
    expect(band.ducked).toBe(true);
    await settle();
    expect(band.ducked).toBe(false);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(band.tune).toBeNull();
    void game.tap(game.answer() as string);
    expect(band.tune).toBe("bounce");
    await settle();
    await finish(game);
    expect(band.tune).toBe("bounce");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(band.tune).toBeNull();
    void game.start();
    await settle();
    expect(band.tune).toBe("jungle");
  });

  it("is quiet at once when the parent turns the music off, and stays so", async () => {
    const { game } = await started();
    game.setMusic(false);
    await settle();
    expect(band.tune).toBeNull();
    await finish(game);
    expect(band.tunes).toEqual(["bounce"]);
  });

  it("says a written word aloud as it asks for it", async () => {
    saveKids(storage, place({ level: "spelling" }));
    const { game } = visit();
    void game.start();
    await settle();
    await toQuestion(game);
    const now = game.step();
    if (now?.type !== "find") throw new Error("a question was expected");
    expect(now.cue).toBe("word");
    expect(said.at(-1)).toBe(now.item);
  });

  it("asks nothing in silence, at any level", async () => {
    for (const level of KIDS_LEVELS) {
      saveKids(storage, place({ level }));
      const { game } = visit();
      void game.start();
      let at = -1;
      while (game.get().phase !== "won") {
        if (game.get().phase === "lesson" && game.get().index !== at && said.at(-1) !== "en/lets-play") {
          at = game.get().index;
          expect(said.length).toBeGreaterThan(0);
        }
        const now = game.step();
        said = [];
        if (now?.type === "meet") game.next();
        else if (now?.type === "pairs") await playPairs(game);
        else if (now?.type === "arrange") {
          for (const piece of now.pieces)
            void game.put(now.tiles.findIndex((tile, place) => tile === piece && !game.get().placed.includes(place)));
        } else {
          const right = game.answer();
          if (right) void game.tap(right);
        }
        await settle();
        await settle();
      }
    }
  });

  it("says a new word twice, and again when its picture is tapped", async () => {
    const { game } = await started();
    await settle();
    expect(said).toEqual(["en/lets-play", "en/meet", "cat", "cat"]);
    game.repeat();
    expect(said.at(-1)).toBe("cat");
    expect(game.get().index).toBe(0);
  });

  it("celebrates right answers only, and shows from the start what the lesson will give", async () => {
    const { game } = await started();
    const prize = game.prize();
    await toQuestion(game);
    const right = game.answer() as string;
    void game.tap(game.options().find((id) => id !== right) as string);
    await settle();
    expect(game.get().cheers).toBe(0);
    void game.tap(right);
    expect(game.get().cheers).toBe(1);
    expect(noises).toEqual([]);
    await settle();
    expect(noises).toHaveLength(1);
    expect(noises[0]).toMatch(new RegExp(` after ${right}$`));
    await finish(game);
    expect(new Set(noises.map((noise) => noise.split(" ")[0])).size).toBeGreaterThan(4);
    expect(noises.at(-1)).toMatch(/^fanfare/);
    expect(game.sticker()).toBe(prize);
  });

  it("puts letters in order, points at the next one after two misses and says the word", async () => {
    saveKids(storage, place({ level: "spelling" }));
    const { game } = visit();
    void game.start();
    await settle();
    while (game.step()?.type !== "arrange") {
      if (game.step()?.type === "meet") game.next();
      else if (game.step()?.type === "pairs") await playPairs(game);
      else void game.tap(game.answer() as string);
      await settle();
    }
    const now = game.step();
    if (now?.type !== "arrange") throw new Error("tiles were expected");
    const { clip, pieces, tiles } = now;
    const at = game.get().index;
    const wrongTile = tiles.findIndex((tile) => tile !== pieces[0]);
    for (let miss = 0; miss < 2; miss += 1) {
      void game.put(wrongTile);
      await settle();
    }
    expect(game.get().placed).toEqual([]);
    expect(tiles[game.tileHint() as number]).toBe(pieces[0]);
    said = [];
    for (const piece of pieces) {
      void game.put(tiles.findIndex((tile, place) => tile === piece && !game.get().placed.includes(place)));
    }
    expect(said[0]).toBe(clip);
    await settle();
    expect(game.get().index).toBe(at + 1);
    game.leave();
    expect(loadKids(storage).unfinished?.played).toContainEqual([clip, false]);
  });

  it("gives a beginner time, and less of it later", async () => {
    const wait = async (level: "pictures" | "spelling") => {
      saveKids(storage, place({ level }));
      const { game } = visit();
      said = [];
      const from = Date.now();
      void game.start();
      await vi.advanceTimersByTimeAsync(CLIP_MS + 100);
      expect(game.step()?.type).toBe("meet");
      expect(said).toEqual(["en/lets-play"]);
      while (game.get().busy) await vi.advanceTimersByTimeAsync(100);
      game.leave();
      return Date.now() - from;
    };
    expect(await wait("pictures")).toBeGreaterThan((await wait("spelling")) + 1000);
  });

  it("takes no guess before the word was heard, and says it twice", async () => {
    const { game } = await started();
    while (game.step()?.type === "meet") {
      game.next();
      if (game.step()?.type === "meet") await settle();
    }
    const right = game.answer() as string;
    void game.tap(right);
    expect(game.get().cheers).toBe(0);
    said = [];
    await vi.advanceTimersByTimeAsync(CLIP_MS * 14);
    expect(said.slice(-2)).toEqual([right, right]);
    void game.tap(right);
    expect(game.get().cheers).toBe(1);
  });

  it("tells a beginner what to do every time and praises, in the child's own language", async () => {
    const { game } = visit();
    game.pickVoice("ru");
    void game.start();
    await settle();
    await finish(game);
    const lines = said.filter((clip) => clip.includes("/"));
    expect(lines.every((clip) => clip.startsWith("ru/"))).toBe(true);
    const count = (...names: string[]) => lines.filter((clip) => names.includes(clip.slice(3))).length;
    expect(count("meet")).toBe(3);
    expect(count("find", "show")).toBe(game.get().steps.filter(({ type }) => type === "find").length);
    expect(count("show")).toBeGreaterThan(0);
    expect(count(...KIDS_PRAISE)).toBe(game.get().cheers);
  });

  it("explains each kind of step once to one who reads, in the child's own language", async () => {
    saveKids(storage, place({ level: "spelling" }));
    const { game } = visit();
    game.pickVoice("ru");
    void game.start();
    await settle();
    await toQuestion(game);
    void game.tap(game.answer() as string);
    await settle();
    expect(game.step()?.type).toBe("find");
    expect(said.filter((clip) => /(meet|find|show)$/.test(clip))).toEqual(["ru/meet", "ru/find"]);
  });

  it("goes from pictures to written words after three lessons without a miss, on the same way", async () => {
    const { game } = await started();
    for (let lesson = 0; lesson < 3; lesson += 1) {
      expect(loadKids(storage).level).toBe("pictures");
      expect(game.get().steps.some((step) => step.type === "find" && step.cue)).toBe(false);
      await finish(game);
      void game.start();
      await settle();
    }
    expect(loadKids(storage)).toMatchObject({ level: "words", done: 3 });
    expect(game.get().steps.some((step) => step.type === "find" && step.cue)).toBe(true);
  });

  it("speaks as the parent picked, else the parent's language, the site's, the device's", () => {
    expect(loadKidsVoiceLang(storage, "ru", "en", "en-US")).toBe("ru");
    expect(loadKidsVoiceLang(storage, "tr", "uk", "en-US")).toBe("uk");
    expect(loadKidsVoiceLang(storage, undefined, "ja", "de-AT")).toBe("de");
    expect(loadKidsVoiceLang(storage, "tr", "ja")).toBe("en");
    saveKidsVoiceLang(storage, "kk");
    expect(loadKidsVoiceLang(storage, "ru", "en", "en-US")).toBe("kk");
  });

  it("falls silent when the grown-up leaves", async () => {
    const { game, voice } = await started();
    await toQuestion(game);
    game.leave();
    said = [];
    await vi.advanceTimersByTimeAsync(60_000);
    expect(voice.stop).toHaveBeenCalled();
    expect(said).toEqual([]);
    expect(game.get().phase).toBe("idle");
  });

  it("is quiet while the page is put away, and asks the step again from its beginning after it", async () => {
    const { game, voice } = await started();
    await toQuestion(game);
    const at = game.get().index;
    show(false);
    said = [];
    await vi.advanceTimersByTimeAsync(60_000);
    expect(voice.stop).toHaveBeenCalled();
    expect(said).toEqual([]);
    expect(band.tune).toBeNull();
    show(true);
    await settle();
    expect(band.tune).toBe("bounce");
    expect(game.get().index).toBe(at);
    expect(said).toContain(game.answer());
  });

  it("takes another voice for the next lesson, not in the middle of one", async () => {
    const { game } = await started();
    game.pickVoice("ru");
    expect(loadKidsVoiceLang(storage)).toBe("ru");
    await finish(game);
    expect(said.filter((clip) => clip.startsWith("ru/"))).toEqual([]);
    void game.start();
    await settle();
    expect(said.some((clip) => clip.startsWith("ru/"))).toBe(true);
  });
});
