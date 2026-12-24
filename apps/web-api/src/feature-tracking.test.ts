import { enrichTrace, getTraceContext, type User } from "@polyglot/core";
import Fastify from "fastify";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildWebApiApp } from "./app.js";
import { installFeatureTracking } from "./feature-tracking.js";
import { ROUTE_FEATURES } from "./route-features.js";
import type { WebServices } from "./services.js";

const LEARNER = { id: 7, subscriptionPlan: "plus" } as User;

async function trackedApp() {
  const record = vi.fn().mockResolvedValue(undefined);
  const app = Fastify();
  app.addHook("preHandler", async (request) => {
    request.learner = LEARNER;
  });
  installFeatureTracking(app, { productEventRepository: { record } } as unknown as WebServices);
  return { app, record };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("which feature an API route belongs to", () => {
  it("is decided for every route, and for no route that is gone", async () => {
    const app = await buildWebApiApp({} as WebServices, {
      port: 0,
      host: "127.0.0.1",
      production: false,
      botToken: "1:x",
      jwtSecret: "s".repeat(32),
      appOrigin: "http://x",
      staticDir: null,
      // Set, so that the development sign-in is registered too.
      devUserId: 1,
      botUsername: "test_bot",
      vapidPublicKey: null,
    });
    await app.ready();
    expect(routesOf(app.printRoutes({ commonPrefix: false })).sort()).toEqual(Object.keys(ROUTE_FEATURES).sort());
  });
});

/** Fastify lists its routes only as a drawn tree: four characters of branch per level, then the path and methods. */
function routesOf(tree: string): string[] {
  const path: string[] = [];
  return tree.split("\n").flatMap((line) => {
    const drawn = /^((?:[│ ] {3})*)[├└]── (.*?)(?: \(([A-Z, ]+)\))?$/.exec(line);
    if (!drawn) return [];
    const depth = (drawn[1] ?? "").length / 4;
    path.splice(depth, path.length, drawn[2] ?? "");
    const url = path.join("");
    const methods = (drawn[3] ?? "")
      .split(", ")
      .filter((method) => method && method !== "HEAD" && method !== "OPTIONS");
    return url.startsWith("/api/") ? methods.map((method) => `${method} ${url}`) : [];
  });
}

describe("counting what a learner uses", () => {
  it("runs the handler and what outlives it inside a trace that names the feature", async () => {
    const { app } = await trackedApp();
    const seen: unknown[] = [];
    app.post("/api/photo/words", async () => {
      setImmediate(() => seen.push(getTraceContext()));
      return {};
    });
    await app.inject({ method: "POST", url: "/api/photo/words", payload: { a: 1 } });
    await vi.waitFor(() => expect(seen).toHaveLength(1));
    expect(seen[0]).toMatchObject({ source: "web.request", feature: "photo", userId: 7, plan: "plus" });
  });

  it("counts a good answer once and a refused one never", async () => {
    const { app, record } = await trackedApp();
    app.post<{ Body: { ok: boolean } }>("/api/photo/words", async (request, reply) =>
      reply.status(request.body.ok ? 200 : 429).send({}),
    );
    await app.inject({ method: "POST", url: "/api/photo/words", payload: { ok: false } });
    await app.inject({ method: "POST", url: "/api/photo/words", payload: { ok: true } });
    expect(record.mock.calls).toEqual([[{ userId: 7, event: "feature.run", context: "photo", plan: "plus" }]]);
  });

  it("does not count a stream that ended in an error", async () => {
    const { app, record } = await trackedApp();
    app.post("/api/translate", async (request) => {
      request.featureFailed = true;
      return {};
    });
    await app.inject({ method: "POST", url: "/api/translate" });
    expect(record).not.toHaveBeenCalled();
  });

  it("takes the more precise name the handler gave", async () => {
    const { app, record } = await trackedApp();
    app.post("/api/translate", async () => {
      enrichTrace({ feature: "clarification" });
      return {};
    });
    await app.inject({ method: "POST", url: "/api/translate" });
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ context: "clarification" }));
  });

  it("counts a screen read many times in one sitting as one use, and the next sitting as another", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-01-01T10:00:00Z") });
    const { app, record } = await trackedApp();
    app.get("/api/dictionary", async () => ({}));
    await app.inject("/api/dictionary");
    await app.inject("/api/dictionary?page=2");
    expect(record).toHaveBeenCalledTimes(1);
    vi.setSystemTime(new Date("2026-01-01T11:00:00Z"));
    await app.inject("/api/dictionary");
    expect(record).toHaveBeenCalledTimes(2);
  });

  it("marks the extension's uses, and leaves games to their own journal", async () => {
    const { app, record } = await trackedApp();
    app.post("/api/ext/lookup", async () => ({}));
    app.post("/api/games/snake", async () => ({}));
    await app.inject({ method: "POST", url: "/api/ext/lookup" });
    await app.inject({ method: "POST", url: "/api/games/snake" });
    expect(record.mock.calls.map(([event]) => event.context)).toEqual(["extension.extension"]);
  });
});
