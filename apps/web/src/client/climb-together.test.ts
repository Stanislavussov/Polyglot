/**
 * Spec — climbing together: a no and a call show at once and are taken back when the server refuses, a yes waits for the
 * friend's place, an earlier answer never undoes a later one, and the badge counts who still waits for an answer.
 */
import { DEFAULT_MONSTER } from "@polyglot/core/learner-profile";
import { beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "../lib/api-error";
import type { Companion, Me } from "../lib/types";
import { createClimbInvite } from "./climb-invite";
import { createClimbTogether } from "./climb-together";

const person = (id: number) => ({ id, nickname: `n${id}`, monster: DEFAULT_MONSTER });
const companion = (id: number, state: Companion["state"]): Companion => ({ ...person(id), state, climb: null });

let me: Pick<Me, "climbAsks">;
let said: string[];
let stored: Companion[];
let answers: ((answer: { companions: Companion[] } | Error) => void)[];

function together() {
  const answer = () =>
    new Promise<{ companions: Companion[] }>((resolve, reject) => {
      answers.push((given) => (given instanceof Error ? reject(given) : resolve(given)));
    });
  return createClimbTogether({
    api: { answerClimb: answer, climbAlone: answer, climbTogether: async () => ({ companions: stored }) },
    language: { t: (key: string) => key },
    learner: { get: () => ({ me }) as never, change: (next) => void Object.assign(me, next) },
    toasts: { done: (text) => void said.push(text) },
  });
}
const shown = (climb: ReturnType<typeof together>) => climb.get().companions?.map(({ id, state }) => `${id} ${state}`);

beforeEach(() => {
  me = { climbAsks: 0 };
  said = [];
  answers = [];
  stored = [companion(2, "asks"), companion(3, "together")];
});

describe("climbing together", () => {
  it("shows a no at once, and counts who still waits", async () => {
    const climb = together();
    await climb.load();
    expect(me.climbAsks).toBe(1);
    const declined = climb.decline(2);
    expect(shown(climb)).toEqual(["3 together"]);
    expect(me.climbAsks).toBe(0);
    answers[0]?.({ companions: [companion(3, "together")] });
    expect(await declined).toBe(true);
  });

  it("waits with a yes for the friend's place", async () => {
    const climb = together();
    await climb.load();
    const joined = climb.join(2);
    expect(shown(climb)).toEqual(["2 asks", "3 together"]);
    answers[0]?.({ companions: [companion(2, "together"), companion(3, "together")] });
    await joined;
    expect(shown(climb)).toEqual(["2 together", "3 together"]);
  });

  it.each([
    [409, "web.climb.full"],
    [404, "web.friends.gone"],
    [500, "web.common.error"],
  ])("puts back what the server refused with %i, and says why", async (status, text) => {
    const climb = together();
    await climb.load();
    const left = climb.alone(3);
    expect(shown(climb)).toEqual(["2 asks"]);
    answers[0]?.(new ApiError(status, {}));
    expect(await left).toBe(false);
    expect(shown(climb)).toEqual(["2 asks", "3 together"]);
    expect(said).toEqual([text]);
  });

  it("does not let the first of two answers undo the second change", async () => {
    const climb = together();
    await climb.load();
    const first = climb.ask(person(7));
    const second = climb.decline(2);
    answers[0]?.({ companions: [...stored, companion(7, "asked")] });
    await first;
    expect(shown(climb)).toEqual(["3 together", "7 asked"]);
    answers[1]?.({ companions: [companion(3, "together"), companion(7, "asked")] });
    await second;
    expect(shown(climb)).toEqual(["3 together", "7 asked"]);
  });
});

describe("calling a friend", () => {
  const invite = (yes: boolean, asked: number[] = []) =>
    createClimbInvite({
      api: { climbLink: async () => ({ token: "c.1" }), friendsToClimb: async () => ({ friends: [person(7)] }) },
      climbTogether: { ask: async ({ id }) => Boolean(asked.push(id)) && yes },
      pages: { origin: () => "https://polyglot.test" },
    });

  it("has the link ready before a button is pressed, and calls a friend once", async () => {
    const asked: number[] = [];
    const sheet = invite(true, asked);
    sheet.open();
    await new Promise((resolve) => setTimeout(resolve));
    expect(sheet.get()).toMatchObject({ link: "https://polyglot.test/friends/?invite=c.1", friends: [person(7)] });
    await Promise.all([sheet.ask(person(7)), sheet.ask(person(7))]);
    expect(asked).toEqual([7]);
    expect(sheet.get().asked.has(7)).toBe(true);
  });

  it("offers the button again when the call was refused", async () => {
    const sheet = invite(false);
    const asked = sheet.ask(person(7));
    expect(sheet.get().asked.has(7)).toBe(true);
    await asked;
    expect(sheet.get().asked.has(7)).toBe(false);
  });
});
