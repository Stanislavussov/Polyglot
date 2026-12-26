/**
 * Spec — a skill of the Path played as a scene:
 * 1. The other person speaks first; the learner's line shows at once, with what to say better once the answer is there.
 * 2. An aim once done stays done, and the line that did it is marked with it.
 * 3. With all three aims done the scene is over, and that is told once, with what was said and what is better said; played again, it starts empty.
 * 4. A line that did not get through is taken back and the reason is said; nothing done before is lost.
 * 5. A reload finds the scene where it was; another skill does not see it.
 * 6. The server gets the last lines only, however long the scene runs, and which aims were done before them.
 * 7. An ending that arrives after the learner has left is told on their next visit, once.
 * 8. When it cannot be played again, what was played before stays.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope } from "vue";

const api = vi.hoisted(() => ({ pathScene: vi.fn() }));
vi.mock("./api", async (original) => ({ ...(await original<typeof import("./api")>()), api }));
vi.mock("./haptics", () => ({ haptic: vi.fn() }));
vi.mock("./i18n", () => ({ t: (key: string) => key }));

import { ApiError } from "./api";
import type { PathSkill, SceneTurn } from "./types";
import { usePathScene } from "./use-path-scene";

const skill: PathSkill = { id: "A1.1.1", title: "", scene: "", aims: ["greet", "name", "ask"], done: false };
const turn = (over: Partial<SceneTurn> = {}): SceneTurn => ({
  reply: "Hi!",
  meaning: "Привет!",
  aims: [null, null, null],
  better: null,
  hints: [],
  words: [],
  ...over,
});
const onDone = vi.fn();
const onLocked = vi.fn();
const play = (of = skill) => usePathScene("en", of, { onLocked, onDone });

beforeEach(() => {
  vi.resetAllMocks();
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => kept.set(key, value),
  });
  api.pathScene.mockResolvedValue(turn());
});

describe("a scene with a shelf", () => {
  const thing = { color: "", size: "", detail: "", inside: "", label: "" };
  const lost: PathSkill = { ...skill, id: "A1.2.2", shelf: { how: "", give: "", things: [thing, thing, thing] } };

  it("keeps what was put aside, and gives the other person another thing the next time", async () => {
    const scene = play(lost);
    const theirs = scene.theirs.value;
    await scene.begin();
    expect(api.pathScene).toHaveBeenLastCalledWith(expect.objectContaining({ theirs }));
    scene.toggle(1);
    scene.toggle(2);
    scene.toggle(1);
    const again = play(lost);
    expect([again.theirs.value, again.aside.value]).toEqual([theirs, [2]]);
    api.pathScene.mockRejectedValueOnce(new Error("offline"));
    await again.begin();
    expect([again.theirs.value, again.aside.value]).toEqual([theirs, [2]]);
    await again.begin();
    expect(again.theirs.value).not.toBe(theirs);
    expect(again.aside.value).toEqual([]);
  });

  it("puts a wrong thing aside and ends with the right one, whatever was left unasked", async () => {
    const scene = play(lost);
    await scene.begin();
    const theirs = scene.theirs.value ?? 0;
    const wrong = (theirs + 1) % 3;
    await scene.give(wrong);
    expect(api.pathScene).toHaveBeenLastCalledWith(
      expect.objectContaining({ gave: wrong, lines: [{ role: "assistant", content: "Hi!" }] }),
    );
    expect([scene.aside.value, scene.done.value]).toEqual([[wrong], false]);
    api.pathScene.mockRejectedValueOnce(new Error("offline"));
    expect(await scene.give(theirs)).toBe(false);
    expect(scene.lines.value.at(-1)?.role).toBe("assistant");
    api.pathScene.mockResolvedValue(turn({ aims: [null, null, "Thanks!"] }));
    expect(await scene.give(theirs)).toBe(true);
    expect(scene.done.value).toBe(true);
    const [played] = onDone.mock.calls[0] ?? [];
    expect(played.said).toEqual(["", "", "Thanks!"]);
    expect(played.lines.every(({ content }: { content: string }) => content !== "")).toBe(true);
  });
});

describe("a scene of the Path", () => {
  it("is opened by the other person and shows the learner's line at once", async () => {
    const scene = play();
    await scene.begin();
    expect(api.pathScene).toHaveBeenLastCalledWith({
      lang: "en",
      skill: "A1.1.1",
      lines: [],
      done: [false, false, false],
    });
    const better = { said: "I are Ann", say: "I am Ann" };
    api.pathScene.mockResolvedValue(turn({ better, aims: [null, "I are Ann", null] }));
    const said = scene.say(" I are Ann ");
    expect(scene.lines.value.at(-1)).toEqual({ role: "user", content: "I are Ann" });
    expect(await said).toBe(true);
    expect(scene.lines.value[1]).toEqual({ role: "user", content: "I are Ann", better, got: [1] });
  });

  it("ends once all three aims are done, whatever the model thinks of the earlier ones later", async () => {
    const scene = play();
    await scene.begin();
    const better = { said: "I'm Ann", say: "I am Ann" };
    api.pathScene.mockResolvedValueOnce(turn({ aims: ["Hi", "I'm Ann", null], better }));
    await scene.say("Hi, I'm Ann");
    api.pathScene.mockResolvedValue(turn({ aims: [null, "Ann", "And you?"] }));
    await scene.say("And you?");
    expect(scene.aims.value).toEqual(["Hi", "I'm Ann", "And you?"]);
    expect(scene.lines.value.at(-2)?.got).toEqual([2]);
    expect(scene.done.value).toBe(true);
    await scene.say("Bye");
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith({
      said: ["Hi", "I'm Ann", "And you?"],
      better: [better],
      lines: scene.lines.value.slice(0, 5),
    });

    api.pathScene.mockResolvedValue(turn());
    await scene.begin();
    expect(scene.lines.value).toHaveLength(1);
    expect(scene.done.value).toBe(false);
  });

  it("takes back a line that did not get through and says why", async () => {
    const scene = play();
    await scene.begin();
    api.pathScene.mockRejectedValueOnce(new Error("offline"));
    expect(await scene.say("Hi")).toBe(false);
    expect(scene.lines.value).toHaveLength(1);
    expect(scene.errorText.value).toBe("web.path.scene.error");
    api.pathScene.mockRejectedValueOnce(new ApiError(429, { code: "limit", reason: "plan", resetAt: "tomorrow" }));
    await scene.say("Hi");
    expect(scene.limit.value).toEqual({ reason: "plan", resetAt: "tomorrow" });
    expect(scene.errorText.value).toBeNull();
    api.pathScene.mockRejectedValueOnce(new ApiError(403, { code: "feature_locked", feature: "mentor" }));
    await scene.say("Hi");
    expect(onLocked).toHaveBeenCalledWith("mentor");
    expect(await scene.say("Hi")).toBe(true);
  });

  it("is found again after a reload, by its own skill only", async () => {
    const scene = play();
    api.pathScene.mockResolvedValue(turn({ aims: ["Hi", null, null], words: [{ text: "hi", meaning: "привет" }] }));
    await scene.begin();
    await scene.say("Hi");
    expect(play().lines.value).toEqual(scene.lines.value);
    expect(play().aims.value).toEqual(["Hi", null, null]);
    expect(play().words.value).toHaveLength(1);
    expect(play({ ...skill, id: "A1.1.2" }).lines.value).toEqual([]);
  });

  it("tells on the next visit of an ending that came after the learner had left", async () => {
    const visit = effectScope();
    const scene = visit.run(() => play());
    await scene?.begin();
    api.pathScene.mockResolvedValue(turn({ aims: ["Hi", "Hi", "Hi"] }));
    const last = scene?.say("Hi");
    visit.stop();
    await last;
    expect(onDone).not.toHaveBeenCalled();
    play().tell();
    play().tell();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("keeps what was played when it cannot be played again", async () => {
    const scene = play();
    await scene.begin();
    api.pathScene.mockResolvedValue(turn({ aims: ["Hi", "Hi", "Hi"] }));
    await scene.say("Hi");
    api.pathScene.mockRejectedValue(new ApiError(429, { code: "mentor_limit", limit: 30 }));
    expect(await scene.begin()).toBe(false);
    expect(scene.done.value).toBe(true);
    expect(scene.lines.value).toHaveLength(3);
    expect(scene.errorText.value).toBe("web.learn.mentor.limit");
  });

  it("sends the last lines only", async () => {
    const scene = play();
    await scene.begin();
    for (let count = 0; count < 25; count++) await scene.say(`line ${count}`);
    const lines = api.pathScene.mock.lastCall?.[0].lines;
    expect(lines).toHaveLength(40);
    expect(lines.at(-1)).toEqual({ role: "user", content: "line 24" });
  });
});
