import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildWebApiApp } from "./app.js";
import type { WebServices } from "./services.js";

describe("an address the build does not have", () => {
  const start = () => {
    const dir = mkdtempSync(join(tmpdir(), "static-"));
    writeFileSync(join(dir, "index.html"), "<p>start</p>");
    return buildWebApiApp({} as WebServices, {
      port: 0,
      host: "127.0.0.1",
      production: false,
      botToken: "1:x",
      jwtSecret: "s".repeat(32),
      appOrigin: "http://x",
      staticDir: dir,
      devUserId: null,
      botUsername: "test_bot",
      vapidPublicKey: null,
    });
  };

  it("answers a script of an earlier build with 404, never with a page the browser would keep as that script", async () => {
    const response = await (await start()).inject({ url: "/_astro/engine.old.js" });
    expect(response.statusCode).toBe(404);
    expect(response.body).toBe("");
  });

  it("opens the start page for an unknown page", async () => {
    const response = await (await start()).inject({ url: "/somewhere/" });
    expect(response.statusCode).toBe(200);
    expect(response.body).toBe("<p>start</p>");
  });
});
