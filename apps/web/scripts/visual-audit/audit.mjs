#!/usr/bin/env node
/**
 * Visual audit of the learner's site against canned API answers (fixtures.mjs) — no web-api, no database.
 * Build first (`pnpm --filter @polyglot/web build`), then:
 *
 *   node scripts/visual-audit/audit.mjs            screenshots + checks into .visual-audit/
 *   node scripts/visual-audit/audit.mjs --serve    just serve the built site with the mocked API, to click around
 *
 * Every page x viewport (390, 820, 1180, 1440) x theme x word length (short, extreme). Each shot is taken on a
 * repeat visit (caches warm, as most pages open) and the checks catch what a screenshot hides:
 * horizontal scroll, layout shift while loading (CLS, first and repeat visit), font sizes off the type scale,
 * fonts other than the two families, and — on Translate — whether the text box moves when the mode changes.
 *
 * Narrow it with env: PAGES=translate,review VIEWS=390x844 THEMES=dark LENS=long UI=ru WORKERS=4 OUT=dir PORT=4399.
 * Playwright comes from the environment (pre-installed in cloud sessions; locally `npx playwright install chromium`).
 */
import fs from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fixtures } from "./fixtures.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(HERE, "../../dist");
const OUT = path.resolve(process.env.OUT ?? path.join(HERE, "../../.visual-audit"));
const PORT = Number(process.env.PORT ?? 4399);
const UI = process.env.UI ?? "en";
const list = (name, fallback) => (process.env[name] ?? fallback).split(",").filter(Boolean);

// The type scale of @docs/agents/web-design.md; the headword's fit-to-width scale is the one allowed exception.
const TYPE_SCALE = new Set(["15px", "17px", "20px", "24px", "30px"]);
const FONT_FAMILIES = new Set(['"DM Sans"', "Manrope"]);

export const PAGES = {
  translate: "/translate/",
  dictionary: "/dictionary/",
  ask: "/dictionary/ask/?id=1",
  review: "/review/",
  progress: "/progress/",
  settings: "/settings/",
  plan: "/plan/",
  learn: "/learn/",
  mentor: "/learn/mentor/",
  grammar: "/learn/grammar/",
  expressions: "/learn/expressions/",
  pick: "/learn/pick/",
  videos: "/learn/videos/",
  articles: "/learn/articles/",
  welcome: "/welcome/",
};

const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
};

function staticFile(urlPath) {
  const clean = path.normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, "");
  for (const candidate of [path.join(DIST, clean), path.join(DIST, clean, "index.html")]) {
    if (candidate.startsWith(DIST) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  }
  return null;
}

/** The built site plus the mocked API on one origin, as web-api serves it in production. */
function startServer(long) {
  const answers = fixtures(long, UI);
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname.startsWith("/api/")) {
      const key = `${req.method} ${url.pathname.slice(4)}`;
      const body = answers[key];
      if (body === undefined) {
        if (req.method === "GET") process.stdout.write(`MISSING ${key}\n`);
        res.writeHead(req.method === "GET" ? 404 : 204, { "content-type": "application/json" });
        return res.end(req.method === "GET" ? "{}" : undefined);
      }
      res.writeHead(200, { "content-type": "application/json" });
      return res.end(JSON.stringify(body));
    }
    const file = staticFile(url.pathname);
    if (!file) {
      res.writeHead(404);
      return res.end();
    }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(PORT, () => resolve(server)));
}

// Runs in the page: what a screenshot alone does not show.
function pageChecks() {
  const root = document.documentElement;
  const sizes = new Set();
  const fonts = new Set();
  for (const el of document.querySelectorAll("body *")) {
    if (el.closest("[aria-hidden=true], .sr-only, svg") || el.children.length > 0 || !el.textContent.trim()) continue;
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") continue;
    sizes.add(style.fontSize);
    fonts.add(style.fontFamily.split(",")[0].trim());
  }
  const result = {
    overflowX: root.scrollWidth > root.clientWidth + 1 ? root.scrollWidth - root.clientWidth : 0,
    sizes: [...sizes].sort(),
    fonts: [...fonts],
    cls: Number(window.__cls.toFixed(4)),
    shifts: window.__shifts.slice(0, 5),
  };
  window.__cls = 0;
  window.__shifts = [];
  return result;
}

function watchShifts() {
  window.__cls = 0;
  window.__shifts = [];
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (entry.hadRecentInput) continue;
      window.__cls += entry.value;
      const node = entry.sources?.[0]?.node;
      window.__shifts.push({ value: Number(entry.value.toFixed(4)), at: Math.round(entry.startTime), node: String(node?.className || node?.nodeName || "?").slice(0, 80) });
    }
  }).observe({ type: "layout-shift", buffered: true });
}

async function settle(page) {
  await page.waitForLoadState("load");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(900);
}

/** Translate's box must stay put while the mode changes (the three modes share one frame, TranslateView). */
async function modeDrift(page, shot) {
  const boxTop = () =>
    page.evaluate(() => {
      const box = [...document.querySelectorAll("textarea")].find((field) => field.offsetParent);
      return box ? Math.round(box.getBoundingClientRect().top + window.scrollY) : null;
    });
  const tops = [await boxTop()];
  for (const index of [1, 2, 0]) {
    await page.locator("button:visible:has(svg.lucide-chevron-down)").first().click({ timeout: 5000 });
    await page.locator("[role=menuitemradio]").nth(index).click();
    await page.waitForTimeout(500);
    tops.push(await boxTop());
    await shot(`mode${index}`);
  }
  return tops;
}

async function audit() {
  if (!fs.existsSync(DIST)) throw new Error(`No build at ${DIST}: run the web build first.`);
  const require = createRequire(import.meta.url);
  const { chromium } = require("playwright");
  fs.mkdirSync(OUT, { recursive: true });
  const servers = { short: await startServer(false) };
  // One port per fixture set would need two origins; instead the long run gets its own server after the short one.
  const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: "localhost,127.0.0.1" } : undefined;
  const browser = await chromium.launch({ proxy });

  const pages = Object.entries(PAGES).filter(([name]) => !process.env.PAGES || list("PAGES", "").includes(name));
  const report = [];
  for (const length of list("LENS", "short,long")) {
    if (!servers[length]) {
      await new Promise((resolve) => servers.short.close(resolve));
      servers.short = undefined;
      servers[length] = await startServer(length === "long");
    }
    const jobs = [];
    for (const [name, url] of pages)
      for (const view of list("VIEWS", "390x844,820x1180,1180x820,1440x900"))
        for (const theme of list("THEMES", "light,dark")) jobs.push({ name, url, view, theme, length });

    const run = async ({ name, url, view, theme }) => {
      const [width, height] = view.split("x").map(Number);
      const phone = width < 768;
      const tag = `${name}_${view}_${theme}_${length}`;
      const context = await browser.newContext({ viewport: { width, height }, isMobile: phone, hasTouch: phone, colorScheme: theme, serviceWorkers: "block" });
      await context.addInitScript(watchShifts);
      const page = await context.newPage();
      page.on("pageerror", (error) => process.stdout.write(`PAGE ERROR ${tag}: ${error.message}\n`));
      const shot = (suffix) => page.screenshot({ path: path.join(OUT, `${tag}${suffix ? `_${suffix}` : ""}.png`), fullPage: true });
      try {
        await page.goto(`http://localhost:${PORT}${url}`);
        await settle(page);
        const first = await page.evaluate(pageChecks);
        await page.reload();
        await settle(page);
        const entry = { tag, name, view, theme, length, firstCls: first.cls, ...(await page.evaluate(pageChecks)) };
        await shot("");
        if (name === "translate") {
          await page.fill("#translate-input", "Hund");
          await page.press("#translate-input", "Enter");
          await page.waitForSelector("article.card", { timeout: 8000 });
          await page.waitForTimeout(1500);
          entry.card = await page.evaluate(pageChecks);
          await shot("card");
          entry.modeBoxTops = await modeDrift(page, shot);
        }
        report.push(entry);
      } catch (error) {
        process.stdout.write(`FAILED ${tag}: ${String(error.message).split("\n")[0]}\n`);
      }
      await context.close();
    };
    let next = 0;
    await Promise.all(
      Array.from({ length: Number(process.env.WORKERS ?? 6) }, async () => {
        while (next < jobs.length) await run(jobs[next++]);
      }),
    );
  }
  await browser.close();
  for (const server of Object.values(servers)) server?.close();
  fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 1));
  summarize(report);
}

function summarize(report) {
  const problems = [];
  for (const entry of report) {
    const checks = [entry, entry.card].filter(Boolean);
    for (const check of checks) {
      if (check.overflowX) problems.push(`${entry.tag}: horizontal scroll by ${check.overflowX}px`);
      const offScale = check.sizes.filter((size) => !TYPE_SCALE.has(size));
      if (offScale.length) problems.push(`${entry.tag}: font sizes off the scale ${offScale.join(" ")} (a fitted headword is fine)`);
      const otherFonts = check.fonts.filter((font) => !FONT_FAMILIES.has(font));
      if (otherFonts.length) problems.push(`${entry.tag}: other fonts ${otherFonts.join(", ")}`);
    }
    // Google's "good" CLS is 0.1; a warm repeat visit should be far below it.
    if (entry.cls > 0.02) problems.push(`${entry.tag}: layout shift on a repeat visit ${entry.cls} ${JSON.stringify(entry.shifts)}`);
    if (entry.firstCls > 0.1) problems.push(`${entry.tag}: layout shift on a first visit ${entry.firstCls}`);
    if (entry.modeBoxTops) {
      const [, mentor, grammar] = entry.modeBoxTops;
      if (mentor !== grammar) problems.push(`${entry.tag}: the text box moves between modes ${entry.modeBoxTops.join(" → ")}`);
    }
  }
  process.stdout.write(`${report.length} shots in ${OUT}\n`);
  process.stdout.write(problems.length ? `${problems.join("\n")}\n` : "No problems found by the checks; now look at the shots.\n");
}

if (process.argv.includes("--serve")) {
  const long = process.env.LENS === "long";
  await startServer(long);
  process.stdout.write(`Serving dist with ${long ? "extreme" : "short"} fixtures on http://localhost:${PORT}/translate/\n`);
} else {
  await audit();
}
