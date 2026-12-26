/**
 * @business What stands around every page opens in a fixed order: the news before the page asks for anything, the page as
 * soon as its language is known, and no page at all for whoever has not finished the first steps.
 */
import { beforeEach, describe, expect, it } from "vitest";
import type { Me } from "../lib/types";
import { createShell, modeOfPage } from "./shell";

let done: string[];
let me: Partial<Me> | null;
let restored: boolean;
const note = (what: string) => void done.push(what);

function shell() {
  return createShell({
    access: { of: () => "ok" },
    connection: { onReturn: () => () => note("connection let go") },
    firstSteps: { levelOffered: () => true, open: () => [] },
    friendNews: {
      follow() {
        note("news followed");
        return () => note("news let go");
      },
    },
    install: { offered: () => false },
    learner: {
      get: () => ({ me }) as never,
      async load() {
        note("learner asked");
        return me as Me | null;
      },
    },
    outbox: { flush: async () => note("answers sent") },
    ownMonster: { restore: () => note("own monster") },
    practice: { step: (mode, step) => note(`${mode} ${step}`) },
    pushes: { autoSwitch: async () => note("reminders") },
    secondWay: { get: () => ({ offered: false }) },
    settings: {
      restore: async () => restored,
      load: (async () => note("settings asked")) as never,
    },
    studyWay: { choosePath: (async () => note("path chosen")) as never, followsPath: () => true },
    triedOut: { restore: () => note("tried out") },
    updates: { watch: (async () => note("updates")) as never },
    wordSaves: { resume: () => note("saves resumed") },
  });
}

beforeEach(() => {
  done = [];
  me = { id: 7, onboarded: true };
  restored = false;
});

describe("the shell", () => {
  it("opens a page: the news first, then the settings, then the learner", async () => {
    const opened = shell();
    expect(await opened.open("dictionary")).toBe(true);

    expect(done).toEqual([
      "own monster",
      "tried out",
      "news followed",
      "settings asked",
      "learner asked",
      "saves resumed",
      "updates",
      "answers sent",
      "reminders",
    ]);
    expect(opened.get().ready).toBe(true);

    done = [];
    opened.stop();
    expect(done).toEqual(["connection let go", "news let go"]);
  });

  it("opens no page for whoever has not finished the first steps", async () => {
    me = { id: 7, onboarded: false };
    const opened = shell();

    expect(await opened.open("dictionary")).toBe(false);
    expect(opened.get().ready).toBe(false);
  });

  it("asks nothing of a newcomer who is taking them", async () => {
    await shell().open("welcome");

    expect(done).not.toContain("learner asked");
    expect(done).not.toContain("news followed");
  });

  it("chooses the Path for whoever sets out on it, but not over again", () => {
    me = { learnsByPath: true };
    shell().setOut();
    expect(done).not.toContain("path chosen");

    me = { learnsByPath: false };
    shell().setOut();
    expect(done).toContain("path chosen");
  });
});

describe("the mode a page counts as practice", () => {
  it("counts a game, but not the pages that only list modes", () => {
    expect(modeOfPage("snake")).toBe("snake");
    expect(modeOfPage("learn")).toBeNull();
    expect(modeOfPage("games")).toBeNull();
  });
});
