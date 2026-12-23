/**
 * One code base, three folders: dist/chrome (also Edge, Brave, Opera, Vivaldi, Yandex Browser),
 * dist/firefox, dist/safari. EXTENSION_SITE points a test build at another website.
 */
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { BROWSERS, manifest } from "./manifest.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const { version } = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { version: string };
const site = new URL(process.env.EXTENSION_SITE ?? "https://learn.polyglot.monster").origin;

rmSync(join(ROOT, "dist"), { recursive: true, force: true });
for (const browser of BROWSERS) {
  const out = join(ROOT, "dist", browser);
  mkdirSync(out, { recursive: true });
  cpSync(join(ROOT, "static"), out, { recursive: true });
  writeFileSync(join(out, "manifest.json"), `${JSON.stringify(manifest(browser, version, site), null, 2)}\n`);
  await build({
    entryPoints: ["background", "card", "connect", "popup"].map((name) => join(ROOT, "src", `${name}.ts`)),
    outdir: out,
    bundle: true,
    // Injected files are classic scripts; an IIFE also keeps their names out of the shared scope.
    format: "iife",
    target: ["chrome110", "firefox140", "safari16.4"],
    loader: { ".css": "text" },
    define: { __SITE__: JSON.stringify(site), __BROWSER__: JSON.stringify(browser) },
  });
}
process.stdout.write(`extension ${version} for ${site}: ${BROWSERS.join(", ")}\n`);
