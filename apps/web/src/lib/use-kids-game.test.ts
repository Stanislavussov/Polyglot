/**
 * Spec — a child alone with the phone:
 *
 * 1. The lesson starts only with its recordings loaded; without them it says so instead of playing in silence.
 * 2. A new card is heard twice and can be turned only then; tapping its picture says the word again.
 * 3. A wrong tap costs nothing: what was tapped is named and taken out of the question, then it is asked again.
 * 4. When one picture is left it is pointed out, so every question ends with the right answer; a child who does nothing
 *    is asked again and helped too. A missed thing comes back later in the same lesson.
 * 5. A sentence is built from left to right and then said whole.
 * 5a. A right answer is celebrated: first the word alone, then praise with a silly noise behind it, another each time.
 * 6. A finished lesson gives a sticker and is kept, with what went well and what was missed.
 * 7. Pairs: two alike stay open, two different ones turn back, and after two misses the right card is pointed out.
 * 8. Every question is heard, a written word too: nobody is asked to read what they were never told. Letters are put in order, a wrong one
 *    costs nothing and after two misses the next one is pointed out. Each level keeps its own way.
 * 8a. The monster explains in the child's own language: each kind of step once a visit and again to a child who is
 *    stuck, always apart from the English. The parent's pick wins over the device's language, that over the site's.
 * 9. Leaving silences the monster, and nothing goes on behind the grown-up's page.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope } from "vue";
import type { KidsVoice } from "./kids-voice";

vi.mock("./haptics", () => ({ haptic: () => undefined }));
const { useKidsGame } = await import("./use-kids-game");
const { loadKids, loadKidsVoiceLang, saveKids, saveKidsVoiceLang } = await import("./kids-store");

const CLIP_MS = 500;
const scopes: ReturnType<typeof effectScope>[] = [];
let said: string[] = [];
let noises: string[] = [];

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
  const scope = effectScope();
  scopes.push(scope);
  const game = scope.run(() => useKidsGame(voice));
  if (!game) throw new Error("no scope");
  return { game, voice };
}
const settle = () => vi.advanceTimersByTimeAsync(CLIP_MS * 7);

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
async function started(done = 0) {
  saveKids({ done, knowledge: {} });
  const { game, voice } = visit();
  void game.start();
  await settle();
  return { game, voice };
}

beforeEach(() => {
  vi.useFakeTimers();
  said = [];
  noises = [];
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  });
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
    saveKids({ done: 0, knowledge: {} });
    const { game } = visit();
    void game.start();
    await vi.advanceTimersByTimeAsync(CLIP_MS + 10);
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
    expect(said).toEqual([right, "en/find", right, right]);
    expect(game.hint.value).toBe(right);
  });

  it("builds a sentence from left to right and says it whole", async () => {
    const { game } = await started(5);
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
    const good = { good: 1, at: 0 };
    expect(loadKids()).toEqual({ done: 1, knowledge: { cat: good, dog: good, fish: good } });
    void game.start();
    await settle();
    expect(game.step.value).toEqual({ type: "meet", item: "apple" });
  });

  it("keeps what was missed, also when the lesson is left halfway", async () => {
    const { game } = await started();
    await toQuestion(game);
    const right = game.answer.value as string;
    void game.tap(game.options.value.find((id) => id !== right) as string);
    await settle();
    void game.tap(right);
    await settle();
    game.leave();
    expect(loadKids().done).toBe(0);
    expect(loadKids().knowledge[right]).toEqual({ good: 0, at: 0 });
  });

  it("says a written word aloud as it asks for it", async () => {
    const { game } = visit();
    game.choose("reader");
    void game.start();
    await settle();
    await toQuestion(game);
    const now = game.step.value;
    if (now?.type !== "find") throw new Error("a question was expected");
    expect(now.cue).toBe("word");
    expect(said.at(-1)).toBe(now.item);
  });

  it("asks nothing in silence, at any age", async () => {
    for (const level of ["little", "reader"] as const) {
      const { game } = visit();
      game.choose(level);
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
    const { game } = visit();
    game.choose("reader");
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
    expect(loadKids("reader").knowledge[clip]).toEqual({ good: 0, at: 0 });
    expect(loadKids("little").knowledge).toEqual({});
  });

  it("explains each kind of step once, in the child's own language", async () => {
    const { game } = visit();
    game.speak("ru");
    void game.start();
    await settle();
    await finish(game);
    const lines = said.filter((clip) => clip.includes("/"));
    expect(lines).toEqual(["ru/lets-play", "ru/meet", "ru/find", "ru/pairs", "ru/you-did-it"]);
    said = [];
    void game.start();
    await settle();
    expect(said).toEqual(["ru/lets-play", "apple", "apple"]);
  });

  it("speaks as the parent picked, else as the device, else as the site", () => {
    expect(loadKidsVoiceLang("uk-UA", "en")).toBe("uk");
    expect(loadKidsVoiceLang("tr-TR", "ru")).toBe("ru");
    expect(loadKidsVoiceLang("tr", "ja")).toBe("en");
    saveKidsVoiceLang("kk");
    expect(loadKidsVoiceLang("uk-UA", "en")).toBe("kk");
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
