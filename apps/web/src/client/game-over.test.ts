/**
 * Spec — a game that is over:
 *
 * 1. It goes to the end of the list of finished ones, each there once; an unreadable list or no storage breaks nothing.
 * 2. The missed words go along only when the learner follows the step, and only to a game that deals them.
 */
import { describe, expect, it } from "vitest";
import { CLOSED, keptIn } from "../../test/client-of";
import type { GamePage, LearnFeatures } from "../lib/learn-modes";
import { createGameOver, noteFinished } from "./game-over";
import { takeMissed } from "./missed-words";

const features: LearnFeatures = { english: false, access: () => "ok" };
const over = (game: GamePage, missed: boolean, storage = keptIn(new Map())) => ({
  storage,
  end: createGameOver({ storage }, { game, language: "de", fromPlan: false, missed, features }),
});

describe("a finished game", () => {
  it("is the last of those finished, each kept once", () => {
    const storage = keptIn(new Map());
    expect(noteFinished(storage, "snake")).toEqual(["snake"]);
    noteFinished(storage, "feed");
    expect(noteFinished(storage, "snake")).toEqual(["feed", "snake"]);
  });

  it("takes an unreadable list for none, and needs no storage", () => {
    expect(noteFinished(keptIn(new Map([["polyglot.gamesFinished", "{"]])), "snake")).toEqual(["snake"]);
    expect(noteFinished(CLOSED, "feed")).toEqual(["feed"]);
  });

  it("hands the missed words over when the learner goes to the game that deals them", () => {
    const { end, storage } = over("snake", true);
    expect(end.next).toMatchObject({ kind: "words", to: "feed" });
    expect(takeMissed(storage, "feed")).toBeNull();
    end.follow([{ entryId: 7 }]);
    expect(takeMissed(storage, "feed")).toMatchObject({ language: "de", again: [7] });
  });

  it("hands nothing over on the way to any other game", () => {
    const { end, storage } = over("snake", false);
    end.follow([{ entryId: 7 }]);
    expect(end.next?.kind).toBe("other");
    expect(takeMissed(storage, "feed")).toBeNull();
  });
});
