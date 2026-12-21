import { describe, expect, it, vi } from "vitest";
import { createBotSignals } from "./bot-signal.js";

describe("createBotSignals", () => {
  it("posts the signal to the bot", () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 202 }));
    createBotSignals("http://bot:9090/", fetchImpl).send("talk-review");
    expect(fetchImpl).toHaveBeenCalledWith(
      "http://bot:9090/signal/talk-review",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("sends nothing without a bot address", () => {
    const fetchImpl = vi.fn<typeof fetch>();
    createBotSignals(undefined, fetchImpl).send("talk-review");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("never fails the caller when the bot is down", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockRejectedValue(new Error("ECONNREFUSED"));
    expect(() => createBotSignals("http://bot:9090", fetchImpl).send("notification-schedule")).not.toThrow();
    await new Promise((resolve) => setImmediate(resolve));
  });
});
