/**
 * Spec: what the stores and the learner's trust depend on.
 * - No build asks to read every site; the only site named is ours, and only its connect page.
 * - Each browser gets the background it can run.
 * - Every language has every string, the stores' length limits hold, and the code uses only
 *   strings that exist.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { BROWSERS, manifest } from "./manifest.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const LOCALES = join(ROOT, "static", "_locales");
type Messages = Record<string, { message: string }>;
const locale = (code: string) => JSON.parse(readFileSync(join(LOCALES, code, "messages.json"), "utf8")) as Messages;

describe("manifest", () => {
  it.each(BROWSERS)("%s asks for nothing beyond the page the learner points at", (browser) => {
    const built = manifest(browser, "1.0.0", "https://learn.example.com");
    expect(built).not.toHaveProperty("host_permissions");
    expect(built.permissions).toEqual(["activeTab", "alarms", "contextMenus", "scripting", "storage"]);
    expect(built.content_scripts).toEqual([{ matches: ["https://learn.example.com/extension/*"], js: ["connect.js"] }]);
  });

  it("gives Chrome a service worker and the others an event page", () => {
    expect(manifest("chrome", "1.0.0", "https://a.b").background).toEqual({ service_worker: "background.js" });
    expect(manifest("firefox", "1.0.0", "https://a.b").background).toEqual({ scripts: ["background.js"] });
    expect(manifest("safari", "1.0.0", "https://a.b").background).toEqual({
      scripts: ["background.js"],
      persistent: false,
    });
  });

  it("drops the port of a local site, which match patterns do not allow", () => {
    expect(manifest("chrome", "1.0.0", "http://localhost:4322").content_scripts[0]?.matches).toEqual([
      "http://localhost/extension/*",
    ]);
  });
});

describe("strings", () => {
  const english = locale("en");
  const keys = Object.keys(english).sort();

  it.each(readdirSync(LOCALES))("%s has every string within the stores' limits", (code) => {
    const messages = locale(code);
    expect(Object.keys(messages).sort()).toEqual(keys);
    expect(messages.extName?.message.length).toBeLessThanOrEqual(75);
    expect(messages.extDescription?.message.length).toBeLessThanOrEqual(132);
  });

  it("covers the website's interface languages", () => {
    const site = fileURLToPath(new URL("../../../packages/core/src/modules/i18n/locales", import.meta.url));
    expect(readdirSync(LOCALES).sort()).toEqual(
      readdirSync(site)
        .map((file) => file.replace(".json", ""))
        .sort(),
    );
  });

  it("has every key the code asks for", () => {
    const source = ["background.ts", "card.ts", "popup.ts", "lib/view.ts"]
      .map((file) => readFileSync(join(ROOT, "src", file), "utf8"))
      .join("\n");
    const used = [...source.matchAll(/(?:msg|getMessage)\("(\w+)"\)|label: "(\w+)"/g)].map((m) => m[1] ?? m[2]);
    expect(used.length).toBeGreaterThan(10);
    expect(used.filter((key) => !keys.includes(key ?? ""))).toEqual([]);
  });
});
