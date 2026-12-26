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
import { ApiError } from "../lib/api-error";
import type { PathSkill, SceneTurn } from "../lib/types";
import { createPathScene, isSceneDone, type PathScene } from "./path-scene";
import type { DeviceStorage } from "./ports";

const api = { pathScene: vi.fn(), savePathWord: vi.fn() };
const offers = { show: vi.fn() };
const kept = new Map<string, string>();
const storage: DeviceStorage = {
  get: (key) => kept.get(key) ?? null,
  set: (key, value) => (value === null ? kept.delete(key) : Boolean(kept.set(key, value))),
};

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
const play = (of = skill) =>
  createPathScene(
    { api, offers, storage, haptics: { play: vi.fn() }, language: { t: (key) => key } },
    { lang: "en", skill: of, onDone },
  );
const say = (scene: PathScene, answer: string) => {
  scene.write(answer);
  return scene.say();
};

beforeEach(() => {
  vi.resetAllMocks();
  kept.clear();
  api.pathScene.mockResolvedValue(turn());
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
    const said = say(scene, " I are Ann ");
    expect(scene.get().lines.at(-1)).toEqual({ role: "user", content: "I are Ann" });
    expect(await said).toBe(true);
    expect(scene.get().lines[1]).toEqual({ role: "user", content: "I are Ann", better, got: [1] });
  });

  it("ends once all three aims are done, whatever the model thinks of the earlier ones later", async () => {
    const scene = play();
    await scene.begin();
    const better = { said: "I'm Ann", say: "I am Ann" };
    api.pathScene.mockResolvedValueOnce(turn({ aims: ["Hi", "I'm Ann", null], better }));
    await say(scene, "Hi, I'm Ann");
    api.pathScene.mockResolvedValue(turn({ aims: [null, "Ann", "And you?"] }));
    await say(scene, "And you?");
    expect(scene.get().aims).toEqual(["Hi", "I'm Ann", "And you?"]);
    expect(scene.get().lines.at(-2)?.got).toEqual([2]);
    expect(isSceneDone(scene.get())).toBe(true);
    await say(scene, "Bye");
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith({
      said: ["Hi", "I'm Ann", "And you?"],
      better: [better],
      lines: scene.get().lines.slice(0, 5),
    });

    api.pathScene.mockResolvedValue(turn());
    await scene.begin();
    expect(scene.get().lines).toHaveLength(1);
    expect(isSceneDone(scene.get())).toBe(false);
  });

  it("takes back a line that did not get through and says why", async () => {
    const scene = play();
    await scene.begin();
    api.pathScene.mockRejectedValueOnce(new Error("offline"));
    expect(await say(scene, "Hi")).toBe(false);
    expect(scene.get().lines).toHaveLength(1);
    expect(scene.get().errorText).toBe("web.path.scene.error");
    api.pathScene.mockRejectedValueOnce(new ApiError(429, { code: "limit", reason: "plan", resetAt: "tomorrow" }));
    await say(scene, "Hi");
    expect(scene.get().limit).toEqual({ reason: "plan", resetAt: "tomorrow" });
    expect(scene.get().errorText).toBeNull();
    api.pathScene.mockRejectedValueOnce(new ApiError(403, { code: "feature_locked", feature: "mentor" }));
    await say(scene, "Hi");
    expect(scene.get().answer).toBe("Hi");
    expect(offers.show).toHaveBeenCalledWith("mentor");
    expect(await say(scene, "Hi")).toBe(true);
  });

  it("is found again after a reload, by its own skill only", async () => {
    const scene = play();
    api.pathScene.mockResolvedValue(turn({ aims: ["Hi", null, null], words: [{ text: "hi", meaning: "привет" }] }));
    await scene.begin();
    await say(scene, "Hi");
    expect(play().get().lines).toEqual(scene.get().lines);
    expect(play().get().aims).toEqual(["Hi", null, null]);
    expect(play().get().words).toHaveLength(1);
    expect(play({ ...skill, id: "A1.1.2" }).get().lines).toEqual([]);
  });

  it("tells on the next visit of an ending that came after the learner had left", async () => {
    const scene = play();
    await scene.begin();
    api.pathScene.mockResolvedValue(turn({ aims: ["Hi", "Hi", "Hi"] }));
    const last = say(scene, "Hi");
    scene.stop();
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
    await say(scene, "Hi");
    api.pathScene.mockRejectedValue(new ApiError(429, { code: "mentor_limit", limit: 30 }));
    expect(await scene.begin()).toBe(false);
    expect(isSceneDone(scene.get())).toBe(true);
    expect(scene.get().lines).toHaveLength(3);
    expect(scene.get().errorText).toBe("web.learn.mentor.limit");
  });

  it("sends the last lines only", async () => {
    const scene = play();
    await scene.begin();
    for (let count = 0; count < 25; count++) await say(scene, `line ${count}`);
    const lines = api.pathScene.mock.lastCall?.[0].lines;
    expect(lines).toHaveLength(40);
    expect(lines.at(-1)).toEqual({ role: "user", content: "line 24" });
  });
});
