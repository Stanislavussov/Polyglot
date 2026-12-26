import { describe, expect, it } from "vitest";
import { type BannerId, bannerFor, type InvitationId, isResting, type Seen, seenAt } from "./banner";
import type { PageName } from "./types";

const EVERYTHING: Record<BannerId, boolean> = {
  offline: true,
  update: true,
  switched: true,
  reward: true,
  push: true,
  "second-way": true,
  steps: true,
  route: true,
  install: true,
  beta: true,
};

const show = (page: PageName, due: Partial<Record<BannerId, boolean>>, turn: InvitationId | null = null) =>
  bannerFor({ page, due, turn });

describe("the one banner above a page", () => {
  it("is the beta line when there is nothing to say, and nothing in the onboarding", () => {
    expect(show("translate", {})).toBe("beta");
    expect(show("review", {})).toBe("beta");
    expect(show("welcome", {})).toBeNull();
  });

  it("goes by one order: what is needed now, news, invitations", () => {
    const due = { ...EVERYTHING };
    const order: (BannerId | null)[] = [];
    for (let next = show("translate", due); next && next !== "beta"; next = show("translate", due)) {
      order.push(next);
      due[next] = false;
    }
    expect(order).toEqual([
      "offline",
      "update",
      "switched",
      "reward",
      "push",
      "second-way",
      "steps",
      "route",
      "install",
    ]);
  });

  it("invites on the start page only, never over a task", () => {
    const invited = { push: true, "second-way": true, route: true, install: true };
    for (const page of ["review", "dictionary", "learn", "snake", "settings", "friends"] as const) {
      expect(show(page, invited)).toBe("beta");
    }
    expect(show("friends", { steps: true })).toBe("steps");
    expect(show("review", { steps: true })).toBe("beta");
  });

  it("tells about a new reward everywhere but on the pages that show it", () => {
    expect(show("dictionary", { reward: true })).toBe("reward");
    expect(show("progress", { reward: true })).toBe("beta");
    expect(show("path", { reward: true })).toBe("beta");
  });

  it("keeps the onboarding to the one thing it has to finish", () => {
    expect(show("welcome", { ...EVERYTHING, offline: false, update: false })).toBeNull();
    expect(show("welcome", { offline: true })).toBe("offline");
  });

  it("puts no other invitation in the place of one just answered", () => {
    expect(show("translate", { install: true }, "route")).toBe("beta");
    expect(show("translate", { route: true, install: true }, "steps")).toBe("beta");
    expect(show("translate", { install: true }, "install")).toBe("install");
  });

  it("still tells news after an invitation, and the invitation comes back after it", () => {
    expect(show("translate", { route: true, reward: true }, "route")).toBe("reward");
    expect(show("translate", { route: true }, "route")).toBe("route");
  });
});

describe("an invitation passed by", () => {
  const day = (n: number, hour = 12) => new Date(2026, 11, n, hour).getTime();
  const seenOn = (...days: number[]) => days.reduce<Seen | undefined>((seen, n) => seenAt(seen, day(n)), undefined);

  it("counts days, not visits", () => {
    expect(seenAt(seenOn(1), day(1, 20)).days).toBe(1);
    expect(seenOn(1, 2)?.days).toBe(2);
  });

  it("rests for a week from the day after the third, then has three days again", () => {
    const seen = seenOn(1, 2, 5);
    expect(isResting(seenOn(1, 2), day(3))).toBe(false);
    expect(isResting(seen, day(5, 20))).toBe(false);
    expect(isResting(seen, day(6))).toBe(true);
    expect(isResting(seen, day(11))).toBe(true);
    expect(isResting(seen, day(12))).toBe(false);
    expect(seenAt(seen, day(12)).days).toBe(1);
  });
});
