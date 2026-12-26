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
let sold: "shortRoute" | null;
let planned: boolean;
let follows: boolean;
const note = (what: string) => void done.push(what);

function shell() {
  return createShell({
    access: { of: () => "ok", needsPlan: (id) => (id === sold ? id : null) },
    connection: { onReturn: () => () => note("connection let go") },
    friendNews: {
      follow() {
        note("news followed");
        return () => note("news let go");
      },
    },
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
    settings: {
      restore: async () => restored,
      load: (async () => note("settings asked")) as never,
    },
    studyWay: { followsPath: () => follows, hasPlan: () => planned },
    triedOut: { restore: () => note("tried out") },
    updates: { watch: (async () => note("updates")) as never },
    wordSaves: { resume: () => note("saves resumed") },
  });
}

beforeEach(() => {
  done = [];
  me = { id: 7, onboarded: true };
  restored = false;
  sold = null;
  planned = true;
  follows = true;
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

  it("closes the plan's page only when neither the Ascent nor a short route is open, and names what can be bought", () => {
    expect(shell().closed("path")).toBeNull();
    planned = false;
    expect(shell().closed("path")).toBe("path");
    sold = "shortRoute";
    expect(shell().closed("pathHistory")).toBe("shortRoute");
    me = null;
    expect(shell().closed("path")).toBeNull();
  });

  it("leads through the day only whoever studies by a plan", () => {
    expect(shell().pathBar("review", "?path=en.review")).toEqual({ stage: { lang: "en", task: "review" } });
    follows = false;
    expect(shell().pathBar("review", "?path=en.review")).toBeNull();
  });
});

describe("the mode a page counts as practice", () => {
  it("counts a game, but not the pages that only list modes", () => {
    expect(modeOfPage("snake")).toBe("snake");
    expect(modeOfPage("learn")).toBeNull();
    expect(modeOfPage("games")).toBeNull();
  });
});
