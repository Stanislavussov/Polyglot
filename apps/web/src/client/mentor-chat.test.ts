/**
 * Spec — the mentor conversation, shared by the Mentor page and the translate page's mentor mode.
 *
 * 1. A question goes to the mentor with the thread so far; question and answer join the thread,
 *    and the thread is kept as a past topic.
 * 2. A failed question leaves the thread as it was and says why: daily mentor limit, plan limit,
 *    too long, anything else. One the plan lacks hands its id to the place instead.
 * 3. "New topic" starts an empty thread; an earlier thread can be resumed.
 * 4. Nothing is sent while a question is on its way, and a blank question is not sent.
 * 5. The phone taps when a question goes out, double-taps when the answer lands, buzzes on a failure.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../lib/api-error";
import { createMentorChat, earlierThreads } from "./mentor-chat";

const mentorChat = vi.fn();
const play = vi.fn();
const onLocked = vi.fn();
let threads = 0;
const open = () =>
  createMentorChat(
    {
      learnApi: { mentorChat },
      haptics: { play },
      ids: { next: () => `thread ${++threads}` },
      language: { t: (key) => key },
      practice: { step: vi.fn() },
      storage: { get: () => null, set: () => true },
    },
    onLocked,
  );

beforeEach(() => {
  onLocked.mockReset();
  mentorChat.mockReset();
  play.mockReset();
});

describe("createMentorChat", () => {
  it("adds the question and the answer to the thread and keeps it as a topic", async () => {
    mentorChat.mockResolvedValue({ question: "q", answer: "Because." });
    const chat = open();
    expect(await chat.ask("Why ser?")).toBe(true);
    expect(chat.get().current.turns).toEqual([
      { role: "user", content: "Why ser?" },
      { role: "assistant", content: "Because." },
    ]);
    expect(chat.get().current.title).toBe("Why ser?");
    expect(chat.get().threads[0]?.id).toBe(chat.get().current.id);

    mentorChat.mockResolvedValue({ question: "q", answer: "Sure." });
    await chat.ask("And estar?");
    expect(mentorChat).toHaveBeenLastCalledWith("And estar?", [
      { role: "user", content: "Why ser?" },
      { role: "assistant", content: "Because." },
    ]);
  });

  it.each([
    ["mentor_limit", () => new ApiError(429, { code: "mentor_limit", limit: 5 }), "errorText"],
    ["limit", () => new ApiError(429, { code: "limit", reason: "plan" }), "limit"],
    ["too_long", () => new ApiError(422, { code: "too_long" }), "errorText"],
    ["network", () => new Error("boom"), "errorText"],
  ] as const)("keeps the thread and explains a failure: %s", async (_name, error, notice) => {
    mentorChat.mockImplementation(async () => {
      throw error();
    });
    const chat = open();
    expect(await chat.ask("Why?")).toBe(false);
    expect(chat.get().current.turns).toEqual([]);
    expect(chat.get()[notice]).toBeTruthy();
  });

  it("hands a refused mentor's id to the place and keeps the thread", async () => {
    mentorChat.mockRejectedValue(new ApiError(403, { code: "feature_locked", feature: "mentor" }));
    const chat = open();
    expect(await chat.ask("Why?")).toBe(false);
    expect(onLocked).toHaveBeenCalledWith("mentor");
    expect(chat.get().current.turns).toEqual([]);
    expect(chat.get().errorText).toBeNull();
  });

  it("taps on send and double-taps on the answer", async () => {
    mentorChat.mockResolvedValue({ question: "q", answer: "A." });
    await open().ask("Why?");
    expect(play.mock.calls).toEqual([["tap"], ["success"]]);
  });

  it("buzzes when the question fails", async () => {
    mentorChat.mockRejectedValue(new Error("boom"));
    await open().ask("Why?");
    expect(play.mock.calls).toEqual([["tap"], ["error"]]);
  });

  it("starts a new topic and resumes an earlier one", async () => {
    mentorChat.mockResolvedValue({ question: "q", answer: "A." });
    const chat = open();
    await chat.ask("First");
    const first = chat.get().current;
    chat.startNew();
    expect(chat.get().current.turns).toEqual([]);
    expect(earlierThreads(chat.get()).map((thread) => thread.id)).toContain(first.id);
    chat.resume(first);
    expect(chat.get().current.turns).toHaveLength(2);
  });

  it("sends nothing blank or while busy", async () => {
    let finish: (value: unknown) => void = () => {};
    mentorChat.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const chat = open();
    expect(await chat.ask("   ")).toBe(false);
    const first = chat.ask("One");
    expect(await chat.ask("Two")).toBe(false);
    finish({ question: "q", answer: "A." });
    await first;
    expect(mentorChat).toHaveBeenCalledTimes(1);
  });
});
