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
 * 9. Leaving silences the monster, and nothing goes on behind the grown-up's page.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope } from "vue";
import { dayOf } from "./kids-memory";
import type { KidsMusic } from "./kids-music";
import type { KidsProgress } from "./kids-store";
import type { KidsVoice } from "./kids-voice";

vi.mock("../platform/haptics", () => ({ haptic: () => undefined }));
const { useKidsGame } = await import("./use-kids-game");
const { loadKids, loadKidsVoiceLang, saveKids, saveKidsVoiceLang } = await import("./kids-store");
const { KIDS_PRAISE } = await import("./kids-lines");
const { KIDS_LEVELS } = await import("./kids-lesson");
const { setMusic } = await import("./kids-music");

const CLIP_MS = 500;
const scopes: ReturnType<typeof effectScope>[] = [];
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
  const scope = effectScope();
  scopes.push(scope);
  const game = scope.run(() => useKidsGame(voice, music));
  if (!game) throw new Error("no scope");
  return { game, voice };
}
const settle = () => vi.advanceTimersByTimeAsync(CLIP_MS * 14);

async function toQuestion(game: ReturnType<typeof visit>["game"]) {
  while (game.step.value?.type === "meet") {
    game.next();
    await settle();
  }
}
async function playPairs(game: ReturnType<typeof visit>["game"]) {
  const now = game.step.value;
  if (now?.type !== "pairs") return;
  for (const id of new Set(now.cards)) {
    for (const [at, card] of now.cards.entries()) {
      if (card !== id) continue;
      void game.turn(at);
      await settle();
    }
  }
}
async function finish(game: ReturnType<typeof visit>["game"]) {
  while (game.phase.value === "lesson") {
    if (game.step.value?.type === "meet") game.next();
    else if (game.step.value?.type === "pairs") await playPairs(game);
    else void game.tap(game.answer.value as string);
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
  saveKids(place({ next: done, done }));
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
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  });
  setMusic(true);
});
afterEach(() => {
  for (const scope of scopes.splice(0)) scope.stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("useKidsGame", () => {
  it("does not start without its recordings", async () => {
    const { game } = visit({ load: () => Promise.reject(new Error("offline")) });
    await game.start();
    expect(game.phase.value).toBe("failed");
  });

  it("turns a card only after it was heard", async () => {
    saveKids(place());
    const { game } = visit();
    void game.start();
    await vi.advanceTimersByTimeAsync(CLIP_MS * 7);
    expect(said.at(-1)).toBe("cat");
    expect(game.step.value).toEqual({ type: "meet", item: "cat" });
    game.next();
    expect(game.index.value).toBe(0);
    await settle();
    game.next();
    expect(game.index.value).toBe(1);
  });

  it("names a wrong tap, asks again and stays on the question", async () => {
    const { game } = await started();
    await toQuestion(game);
    const right = game.answer.value as string;
    const other = game.options.value.find((id) => id !== right) as string;
    const at = game.index.value;
    said = [];
    void game.tap(other);
    expect(game.wrong.value).toBe(other);
    await settle();
    expect(said).toEqual([other, "en/oops", right]);
    expect(game.index.value).toBe(at);
    expect(game.wrong.value).toBeNull();
    // Two pictures in the first question: the one left is pointed out, the other cannot be tapped again.
    expect(game.hint.value).toBe(right);
    said = [];
    void game.tap(other);
    expect(said).toEqual([]);
  });

  it("asks a missed thing once more in the same lesson", async () => {
    const { game } = await started();
    await toQuestion(game);
    const right = game.answer.value as string;
    const before = game.steps.value.length;
    void game.tap(game.options.value.find((id) => id !== right) as string);
    await settle();
    expect(game.steps.value).toHaveLength(before + 1);
  });

  it("turns two different cards back, then points at the pair", async () => {
    const { game } = await started();
    while (game.step.value?.type !== "pairs") {
      if (game.step.value?.type === "meet") game.next();
      else void game.tap(game.answer.value as string);
      await settle();
    }
    const { cards } = game.step.value;
    const other = cards.findIndex((id) => id !== cards[0]);
    for (let miss = 0; miss < 2; miss += 1) {
      void game.turn(0);
      await settle();
      expect(game.open.value).toEqual([0]);
      void game.turn(other);
      expect(band.ducked).toBe(true);
      await settle();
      expect(game.open.value).toEqual([]);
    }
    void game.turn(0);
    await settle();
    expect(cards[game.cardHint.value as number]).toBe(cards[0]);
    expect(game.cardHint.value).not.toBe(0);
    void game.turn(game.cardHint.value as number);
    await settle();
    expect(game.matched.value).toHaveLength(2);
    expect(game.cardHint.value).toBeNull();
  });

  it("asks a silent child again, helps, and then waits quietly", async () => {
    const { game } = await started();
    await toQuestion(game);
    const right = game.answer.value;
    said = [];
    await vi.advanceTimersByTimeAsync(120_000);
    expect(said.filter((clip) => clip === right).length).toBeGreaterThanOrEqual(3);
    expect(said.filter((clip) => clip.includes("/"))).toEqual(["en/find"]);
    expect(game.hint.value).toBe(right);
  });

  it("builds a sentence from left to right and says it whole", async () => {
    const { game } = await started(4);
    const now = game.step.value;
    if (now?.type !== "build") throw new Error("a sentence was expected");
    expect(said.at(-1)).toBe(now.sentence.id);
    void game.tap(now.sentence.slots[0]);
    await settle();
    expect(game.slot.value).toBe(1);
    expect(game.answer.value).toBe(now.sentence.slots[1]);
    said = [];
    void game.tap(now.sentence.slots[1]);
    await settle();
    expect(said.slice(0, 2)).toEqual([now.sentence.slots[1], now.sentence.id]);
    expect(game.index.value).toBe(1);
  });

  it("gives a sticker, keeps the lesson and goes on to the next one", async () => {
    const { game } = await started();
    await finish(game);
    expect(game.phase.value).toBe("won");
    expect(game.sticker.value).toBe("unicorn");
    const day = dayOf(new Date());
    const good = { good: 1, due: day + 1 };
    const knowledge = { cat: good, dog: good, fish: good };
    expect(loadKids()).toEqual(place({ done: 1, next: 1, lastDay: day, today: 1, knowledge, pull: 1 }));
    void game.start();
    await settle();
    expect(game.steps.value).toContainEqual({ type: "meet", item: "apple" });
  });

  it("goes on where it was left the same day, without a word about leaving", async () => {
    const { game } = await started();
    await toQuestion(game);
    const right = game.answer.value as string;
    void game.tap(game.options.value.find((id) => id !== right) as string);
    await settle();
    const { value: at } = game.index;
    const { value: steps } = game.steps;
    // No leave(): the browser was simply closed.
    const { game: later } = visit();
    void later.start();
    await settle();
    expect(later.index.value).toBe(at);
    expect(later.steps.value).toEqual(steps);
    await finish(later);
    expect(loadKids()).toMatchObject({ done: 1, next: 1, unfinished: null });
    expect(loadKids().knowledge[right]?.good).toBe(0);
  });

  it("asks the next day for what half a lesson showed, instead of showing it again", async () => {
    const { game } = await started();
    await toQuestion(game);
    const shown = game.steps.value.slice(0, game.index.value).flatMap((s) => (s.type === "meet" ? [s.item] : []));
    expect(shown.length).toBeGreaterThan(0);
    game.leave();
    vi.setSystemTime(new Date(2026, 11, 25, 12));
    void game.start();
    await settle();
    const met = game.steps.value.flatMap((s) => (s.type === "meet" ? [s.item] : []));
    expect(met.length).toBeGreaterThan(0);
    for (const id of shown) expect(met).not.toContain(id);
  });

  it("puts the monster to sleep after three lessons, wakes it for one more and is awake the next day", async () => {
    const { game } = await started();
    for (const asleep of [false, false, true, true]) {
      if (game.phase.value === "won") void game.start();
      await settle();
      expect(game.sleepy.value).toBe(false);
      await finish(game);
      expect(said.at(-1)).toBe(asleep ? "en/bye" : "en/you-did-it");
      expect(game.sleepy.value).toBe(asleep);
      expect(band.tune === null).toBe(asleep);
      expect(noises.at(-1)).toMatch(asleep ? /^goodnight/ : /^fanfare/);
    }
    expect(loadKids()).toMatchObject({ done: 4, today: 4 });
    vi.setSystemTime(new Date(2026, 11, 25, 12));
    void game.start();
    await settle();
    await finish(game);
    expect(game.sleepy.value).toBe(false);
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
    void game.tap(game.answer.value as string);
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
    setMusic(false);
    await settle();
    expect(band.tune).toBeNull();
    await finish(game);
    expect(band.tunes).toEqual(["bounce"]);
  });

  it("says a written word aloud as it asks for it", async () => {
    saveKids(place({ level: "spelling" }));
    const { game } = visit();
    void game.start();
    await settle();
    await toQuestion(game);
    const now = game.step.value;
    if (now?.type !== "find") throw new Error("a question was expected");
    expect(now.cue).toBe("word");
    expect(said.at(-1)).toBe(now.item);
  });

  it("asks nothing in silence, at any level", async () => {
    for (const level of KIDS_LEVELS) {
      saveKids(place({ level }));
      const { game } = visit();
      void game.start();
      let at = -1;
      while (game.phase.value !== "won") {
        if (game.phase.value === "lesson" && game.index.value !== at && said.at(-1) !== "en/lets-play") {
          at = game.index.value;
          expect(said.length).toBeGreaterThan(0);
        }
        const now = game.step.value;
        said = [];
        if (now?.type === "meet") game.next();
        else if (now?.type === "pairs") await playPairs(game);
        else if (now?.type === "arrange") {
          for (const piece of now.pieces)
            void game.put(now.tiles.findIndex((tile, place) => tile === piece && !game.placed.value.includes(place)));
        } else if (game.answer.value) void game.tap(game.answer.value);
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
    expect(game.index.value).toBe(0);
  });

  it("celebrates right answers only, and shows from the start what the lesson will give", async () => {
    const { game } = await started();
    const { value: prize } = game.prize;
    await toQuestion(game);
    const right = game.answer.value as string;
    void game.tap(game.options.value.find((id) => id !== right) as string);
    await settle();
    expect(game.cheers.value).toBe(0);
    void game.tap(right);
    expect(game.cheers.value).toBe(1);
    expect(noises).toEqual([]);
    await settle();
    expect(noises).toHaveLength(1);
    expect(noises[0]).toMatch(new RegExp(` after ${right}$`));
    await finish(game);
    expect(new Set(noises.map((noise) => noise.split(" ")[0])).size).toBeGreaterThan(4);
    expect(noises.at(-1)).toMatch(/^fanfare/);
    expect(game.sticker.value).toBe(prize);
  });

  it("puts letters in order, points at the next one after two misses and says the word", async () => {
    saveKids(place({ level: "spelling" }));
    const { game } = visit();
    void game.start();
    await settle();
    while (game.step.value?.type !== "arrange") {
      if (game.step.value?.type === "meet") game.next();
      else if (game.step.value?.type === "pairs") await playPairs(game);
      else void game.tap(game.answer.value as string);
      await settle();
    }
    const { clip, pieces, tiles } = game.step.value;
    const at = game.index.value;
    const wrongTile = tiles.findIndex((tile) => tile !== pieces[0]);
    for (let miss = 0; miss < 2; miss += 1) {
      void game.put(wrongTile);
      await settle();
    }
    expect(game.placed.value).toEqual([]);
    expect(tiles[game.tileHint.value as number]).toBe(pieces[0]);
    said = [];
    for (const piece of pieces) {
      void game.put(tiles.findIndex((tile, place) => tile === piece && !game.placed.value.includes(place)));
    }
    expect(said[0]).toBe(clip);
    await settle();
    expect(game.index.value).toBe(at + 1);
    game.leave();
    expect(loadKids().unfinished?.played).toContainEqual([clip, false]);
  });

  it("gives a beginner time, and less of it later", async () => {
    const wait = async (level: "pictures" | "spelling") => {
      saveKids(place({ level }));
      const { game } = visit();
      said = [];
      const from = Date.now();
      void game.start();
      await vi.advanceTimersByTimeAsync(CLIP_MS + 100);
      expect(game.step.value?.type).toBe("meet");
      expect(said).toEqual(["en/lets-play"]);
      while (game.busy.value) await vi.advanceTimersByTimeAsync(100);
      game.leave();
      return Date.now() - from;
    };
    expect(await wait("pictures")).toBeGreaterThan((await wait("spelling")) + 1000);
  });

  it("takes no guess before the word was heard, and says it twice", async () => {
    const { game } = await started();
    while (game.step.value?.type === "meet") {
      game.next();
      if (game.step.value?.type === "meet") await settle();
    }
    const right = game.answer.value as string;
    void game.tap(right);
    expect(game.cheers.value).toBe(0);
    said = [];
    await vi.advanceTimersByTimeAsync(CLIP_MS * 14);
    expect(said.slice(-2)).toEqual([right, right]);
    void game.tap(right);
    expect(game.cheers.value).toBe(1);
  });

  it("tells a beginner what to do every time and praises, in the child's own language", async () => {
    const { game } = visit();
    game.speak("ru");
    void game.start();
    await settle();
    await finish(game);
    const lines = said.filter((clip) => clip.includes("/"));
    expect(lines.every((clip) => clip.startsWith("ru/"))).toBe(true);
    const count = (...names: string[]) => lines.filter((clip) => names.includes(clip.slice(3))).length;
    expect(count("meet")).toBe(3);
    expect(count("find", "show")).toBe(game.steps.value.filter(({ type }) => type === "find").length);
    expect(count("show")).toBeGreaterThan(0);
    expect(count(...KIDS_PRAISE)).toBe(game.cheers.value);
  });

  it("explains each kind of step once to one who reads, in the child's own language", async () => {
    saveKids(place({ level: "spelling" }));
    const { game } = visit();
    game.speak("ru");
    void game.start();
    await settle();
    await toQuestion(game);
    void game.tap(game.answer.value as string);
    await settle();
    expect(game.step.value?.type).toBe("find");
    expect(said.filter((clip) => /(meet|find|show)$/.test(clip))).toEqual(["ru/meet", "ru/find"]);
  });

  it("goes from pictures to written words after three lessons without a miss, on the same way", async () => {
    const { game } = await started();
    for (let lesson = 0; lesson < 3; lesson += 1) {
      expect(loadKids().level).toBe("pictures");
      expect(game.steps.value.some((step) => step.type === "find" && step.cue)).toBe(false);
      await finish(game);
      void game.start();
      await settle();
    }
    expect(loadKids()).toMatchObject({ level: "words", done: 3 });
    expect(game.steps.value.some((step) => step.type === "find" && step.cue)).toBe(true);
  });

  it("speaks as the parent picked, else the parent's language, the site's, the device's", () => {
    expect(loadKidsVoiceLang("ru", "en", "en-US")).toBe("ru");
    expect(loadKidsVoiceLang("tr", "uk", "en-US")).toBe("uk");
    expect(loadKidsVoiceLang(undefined, "ja", "de-AT")).toBe("de");
    expect(loadKidsVoiceLang("tr", "ja")).toBe("en");
    saveKidsVoiceLang("kk");
    expect(loadKidsVoiceLang("ru", "en", "en-US")).toBe("kk");
  });

  it("falls silent when the grown-up leaves", async () => {
    const { game, voice } = await started();
    await toQuestion(game);
    game.leave();
    said = [];
    await vi.advanceTimersByTimeAsync(60_000);
    expect(voice.stop).toHaveBeenCalled();
    expect(said).toEqual([]);
    expect(game.phase.value).toBe("idle");
  });
});
