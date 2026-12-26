/**
 * Spec — the plan on the page:
 * 1. A tap shows at once, before the server answers.
 * 2. Of several quick taps the last one stays, whatever order the answers come in.
 * 3. A save that fails is taken back, and the page says so.
 * 4. The page opened next reads the plan only after a save made on the page before it, failed or not.
 * 5. What a look at the progress says goes away at the answer, and comes back when the answer could not be saved.
 * 6. A quiet refresh brings what changed elsewhere; one that fails or meets a newer tap leaves the page as it is.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ path: vi.fn(), savePath: vi.fn(), answerCheckup: vi.fn(), levelStep: vi.fn() }));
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
    eased: false,
    checkup: null,
    checkupDue: false,
    practice: ["mentor"],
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

  it("refreshes without a word, and never over a newer tap", async () => {
    api.path.mockResolvedValueOnce({ languages: [language()] });
    const path = usePath();
    await path.load();
    api.path.mockResolvedValueOnce({ languages: [language(["B1-1"])] });
    await path.refresh();
    expect(done(path)).toEqual(["B1-1"]);

    api.path.mockRejectedValueOnce(new Error("offline"));
    await path.refresh();
    expect(path.failed.value).toBe(false);
    expect(done(path)).toEqual(["B1-1"]);

    let answer = (_: unknown): void => {};
    api.path.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    let stored = (_: unknown): void => {};
    api.savePath.mockReturnValue(new Promise((resolve) => (stored = resolve)));
    const late = path.refresh();
    await vi.waitFor(() => expect(api.path).toHaveBeenCalledTimes(4));
    const save = path.save({ lang: "en", steps: ["B1-1", "B1-2"] });
    answer({ languages: [language()] });
    await late;
    expect(done(path)).toEqual(["B1-1", "B1-2"]);
    stored({ languages: [language(["B1-1", "B1-2"])] });
    await save;
  });

  it.each([
    ["lands", async () => ({ languages: [language()] })],
    ["fails", async () => Promise.reject(new Error("offline"))],
  ])("another page waits until the save %s", async (_, answer) => {
    const calls: string[] = [];
    api.path.mockImplementation(async () => (calls.push("read"), { languages: [language()] }));
    api.savePath.mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      calls.push("saved");
      return answer();
    });
    void usePath().save({ lang: "en", practicedToday: true });
    await usePath().load();
    expect(calls[0]).toBe("saved");
    expect(calls.at(-1)).toBe("read");
  });

  it("puts away what the look at the progress says, and back when that fails", async () => {
    const told = language();
    if (told.plan) told.plan.checkup = { day: "2026-12-25", good: "a", next: "b", changed: true };
    api.path.mockResolvedValue({ languages: [told] });
    api.answerCheckup.mockRejectedValue(new Error("offline"));
    const path = usePath();
    await path.load();
    const saved = path.answerCheckup("en", "2026-12-25", "kept");
    expect(path.languages.value?.[0]?.plan?.checkup).toBeNull();
    await saved;
    expect(path.failed.value).toBe(true);
    expect(path.languages.value?.[0]?.plan?.checkup).toMatchObject({ day: "2026-12-25" });
  });
});
