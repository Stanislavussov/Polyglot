import { beforeEach, describe, expect, it } from "vitest";
import { forgetThread, loadThreads, newThread, saveThread } from "./mentor-threads";
import type { DeviceStorage } from "./ports";

let storage: DeviceStorage;
beforeEach(() => {
  const kept = new Map<string, string>();
  storage = {
    get: (key) => kept.get(key) ?? null,
    set: (key, value) => !!kept.set(key, value ?? ""),
  };
});

describe("mentor threads (kept on the device)", () => {
  it("titles a thread by its first question, cut to one line's worth", () => {
    expect(newThread("ID", "Is it formal?").title).toBe("Is it formal?");
    expect(newThread("ID", "x".repeat(80)).title).toBe(`${"x".repeat(60)}…`);
  });

  it("keeps the latest thread first, replaces one it already holds, and survives a reload", () => {
    const first = { ...newThread("1", "one"), turns: [{ role: "user" as const, content: "one" }] };
    const second = newThread("2", "two");
    let threads = saveThread(storage, [], first);
    threads = saveThread(storage, threads, second);
    threads = saveThread(storage, threads, {
      ...first,
      turns: [...first.turns, { role: "assistant", content: "yes" }],
    });

    expect(threads.map((thread) => thread.title)).toEqual(["one", "two"]);
    expect(loadThreads(storage)).toEqual(threads);
  });

  it("forgets one thread for good, leaving the others in order", () => {
    const first = newThread("1", "first");
    const second = newThread("2", "second");
    const kept = saveThread(storage, saveThread(storage, [], first), second);
    const left = forgetThread(storage, kept, first.id);
    expect(left.map((thread) => thread.id)).toEqual([second.id]);
    expect(loadThreads(storage).map((thread) => thread.id)).toEqual([second.id]);
  });

  it("reads broken storage as no history", () => {
    storage.set("polyglot.mentor.threads", "{not json");
    expect(loadThreads(storage)).toEqual([]);
  });
});
