/**
 * Spec — the plan on the page:
 * 1. A tap shows at once, before the server answers.
 * 2. Of several quick taps the last one stays, whatever order the answers come in.
 * 3. A save that fails is taken back, and the page says so.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ path: vi.fn(), savePath: vi.fn(), levelStep: vi.fn() }));
vi.mock("./api", () => ({ api }));

import type { PathLanguage } from "./types";
import { usePath } from "./use-path";

const language = (steps: string[] = []): PathLanguage => ({
  lang: "en",
  level: { title: "Between A2 and B1", text: "…" },
  opensAt: null,
  plan: {
    goal: "B1",
    minutes: 30,
    arrivals: [{ minutes: 30, at: "2028-01-01T00:00:00Z" }],
    tasks: [{ id: "practice", done: false, count: 0, target: 1 }],
    level: "B1",
    steps: ["B1-1", "B1-2"].map((id) => ({ id, done: steps.includes(id), practice: ["mentor", "grammar"] })),
  },
});

const done = (path: ReturnType<typeof usePath>) =>
  path.languages.value?.[0]?.plan?.steps.filter((step) => step.done).map(({ id }) => id);

beforeEach(() => vi.resetAllMocks());

describe("the plan on the page", () => {
  it("shows quick taps at once and keeps the last", async () => {
    api.path.mockResolvedValue({ languages: [language()] });
    api.savePath.mockImplementation(async ({ steps }) => ({ languages: [language(steps)] }));
    const path = usePath();
    await path.load();
    void path.save({ lang: "en", steps: ["B1-1"] });
    expect(done(path)).toEqual(["B1-1"]);
    const last = path.save({ lang: "en", steps: ["B1-1", "B1-2"] });
    expect(done(path)).toEqual(["B1-1", "B1-2"]);
    await last;
    expect(done(path)).toEqual(["B1-1", "B1-2"]);
    expect(api.savePath).toHaveBeenCalledTimes(2);
  });

  it("takes a failed save back and says so", async () => {
    api.path.mockResolvedValue({ languages: [language()] });
    api.savePath.mockRejectedValue(new Error("offline"));
    const path = usePath();
    await path.load();
    const saved = path.save({ lang: "en", practicedToday: true });
    expect(path.languages.value?.[0]?.plan?.tasks[0]?.done).toBe(true);
    await saved;
    expect(path.languages.value?.[0]?.plan?.tasks[0]?.done).toBe(false);
    expect(path.failed.value).toBe(true);
  });
});
