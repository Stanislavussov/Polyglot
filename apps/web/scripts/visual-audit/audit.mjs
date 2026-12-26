#!/usr/bin/env node
/**
 * Visual audit of the learner's site against canned API answers (fixtures.mjs) — no web-api, no database.
 * Build first (`pnpm --filter @polyglot/web build`), then:
 *
 *   node scripts/visual-audit/audit.mjs            screenshots + checks into .visual-audit/
 *   node scripts/visual-audit/audit.mjs --serve    just serve the built site with the mocked API, to click around
 *
 * Every page x viewport (390, 820, 1180, 1440) x theme x word length (short, extreme, and `phrasal`: a phrasal verb with every part of its card filled in). Each shot is taken on a
 * repeat visit (caches warm, as most pages open) and the checks catch what a screenshot hides:
 * horizontal scroll, layout shift while loading (CLS, first and repeat visit), font sizes off the type scale,
 * WCAG AA contrast of every text and of the edge of every control that only its border outlines,
 * fonts other than the two families, and — on Translate — whether the text box moves when the mode changes.
 *
 * BROWSER=webkit runs the same in Safari's engine, the one behind every browser on an iPhone or iPad.
 * VIEWS=all takes every screen of @docs/agents/web-design.md, "Every screen and platform", instead of the four.
 *
 * PATH_STARTED=1 has the day's plan under way, so its bar leads over every page.
 * TOPICS=1 has the learner's topics chosen.
 * NOW=2026-07-15T21:00 stops the clock of the page at that time (menus that wait for a moment do not open then): the sky of the Ascent follows the hour and the season.
 * PATH_DONE=1 has everything of the day's plan done. PATH_NEXT=review (or words, learn) has everything before it done.
 * Narrow it with env: PAGES=translate,review VIEWS=390x844 THEMES=dark LENS=phrasal UI=ru WORKERS=4 OUT=dir PORT=4399.
 * ACCESS='{"snake":"locked","feed":"off"}' shows features moved to a dearer plan or kept to testers.
 * ACCESS='{"path":"off"}' is what everyone but testers has: the short route without the Ascent (pathShort, steps, progress, translate).
 * Playwright comes from the environment (pre-installed in cloud sessions; locally `npx playwright install chromium`).
 */
import fs from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_MONSTER } from "@polyglot/core/learner-profile";
import { fullPhrase, phraseWords } from "@polyglot/core/run-phrases";
import runPhrases from "@polyglot/core/run-phrases.json" with { type: "json" };
import { fixtures, translateStream, withLazyDetails } from "./fixtures.mjs";
import { withPhrasalVerb } from "./phrasal-verb.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(HERE, "../../dist");
const OUT = path.resolve(process.env.OUT ?? path.join(HERE, "../../.visual-audit"));
const PORT = Number(process.env.PORT ?? 4399);
const UI = process.env.UI ?? "en";
/** Everyone but testers has the short route alone. */
const HAS_ASCENT = JSON.parse(process.env.ACCESS ?? "{}").path !== "off";
/** The first visit takes the native language from the device; never English, which has a step of its own for its learners. */
const NEWCOMER = UI === "en" ? "ru" : UI;
const list = (name, fallback) => (process.env[name] ?? fallback).split(",").filter(Boolean);

// Small and large phones upright and on their side, a tablet's split view, iPad mini, iPad and iPad Pro both ways, computers.
const ALL_VIEWS =
  "320x568,360x740,390x844,430x932,667x375,844x390,507x1024,744x1133,1133x744,820x1180,1180x820,1024x1366,1366x1024,1440x900,1920x1080".split(",");

// The account is asked with the time zone in its address, which a plain "**/api/me" does not match.
const ME = /\/api\/me(\?|$)/;

// The type scale of @docs/agents/web-design.md; 12px is the phone navigation bar's label only.
const TYPE_SCALE = new Set(["12px", "16px", "18px", "20px", "24px", "30px"]);
// Text on the screen of a game being played (.game-type).
const GAME_TYPE_SCALE = new Set(["15px", "17px", "20px", "24px", "30px"].map((size) => `${size} in a game`));
const FONT_FAMILIES = new Set(["DM Sans", "Manrope"]);

export const PAGES = {
  translate: "/translate/",
  // The same page with a photo opened: its translation, the languages, the words, and the plan that lacks it.
  photo: "/translate/",
  dictionary: "/dictionary/",
  ask: "/dictionary/ask/?id=1",
  review: "/review/",
  progress: "/progress/",
  path: "/path/",
  // One skill of the Path; with LENS=long the page has the texts of C1.
  pathScene: "/path/",
  pathHistory: "/path/history/",
  pathPastDay: "/review/?day=2026-12-24&lang=de",
  pathStage: "/review/?path=en.review",
  // A day of the Path from its first button to the scene.
  pathDay: "/path/",
  // A learner of two languages with a plan for each: nothing opened from one of them is in the other.
  pathLangs: "/path/",
  // A short route from the choice to its end, by a newcomer to the language.
  pathShort: "/path/",
  settings: "/settings/",
  plan: "/plan/",
  // Where the browser extension sends someone: the plans open by themselves at the line it names.
  planlink: "/plan/?feature=extension",
  locked: "/dictionary/",
  learn: "/learn/",
  games: "/learn/games/",
  mentor: "/learn/mentor/",
  rules: "/learn/rules/",
  rulesTopic: "/learn/rules/?topic=en.verb.past-background",
  rulesLesson: "/learn/rules/?lesson=en.verb.past-background/1",
  grammar: "/learn/grammar/",
  expressions: "/learn/expressions/",
  memes: "/learn/memes/",
  pick: "/learn/pick/",
  videos: "/learn/videos/",
  articles: "/learn/articles/",
  talk: "/learn/talk/",
  lesson: "/learn/lesson/",
  mistakes: "/learn/mistakes/",
  practice: "/learn/mistakes/?practice=1",
  snake: "/learn/snake/",
  feed: "/learn/feed/",
  explain: "/learn/explain/",
  run: "/learn/run/",
  lock: "/learn/lock/",
  slope: "/learn/slope/",
  radio: "/learn/radio/",
  kids: "/learn/kids/",
  welcome: "/welcome/",
  extension: "/extension/?challenge=audit",
  card: "/extension/",
  monster: "/monster/",
  steps: "/translate/",
  // Everything that asks for attention above a page, due at once: one at a time, in the order of lib/banner.ts.
  banners: "/translate/",
  friends: "/friends/",
  invite: "/friends/?invite=w.audit",
  climbInvite: "/friends/?invite=c.audit",
  words: "/friends/words/?with=3",
  friend: "/friends/profile/?with=3",
  share: "/dictionary/",
  icons: "/dictionary/",
  send: "/dictionary/?sendTo=3",
  promo: "/promo/?code=SPRING",
  promoEntry: "/promo/",
  testlink: "/test/#audit",
};

const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".mp3": "audio/mpeg",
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

async function sentJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString() || "{}");
}

/** The built site plus the mocked API on one origin, as web-api serves it in production. */
function startServer(length) {
  const base = fixtures(length === "long", UI);
  const answers = withLazyDetails(length === "phrasal" ? withPhrasalVerb(base) : base);
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname.startsWith("/api/")) {
      const key = `${req.method} ${url.pathname.slice(4)}`;
      // No news here: "no content" ends the stream, and an open connection would never let the network fall idle.
      if (key === "GET /friends/live") return res.writeHead(204).end();
      const answer = answers[key];
      // A function answers by what was sent.
      const body = typeof answer === "function" ? answer(await sentJson(req), url.searchParams) : answer;
      if (body === undefined) {
        if (req.method === "GET") process.stdout.write(`MISSING ${key}\n`);
        res.writeHead(req.method === "GET" ? 404 : 204, { "content-type": "application/json" });
        return res.end(req.method === "GET" ? "{}" : undefined);
      }
      // The web asks for the card as a stream, as web-api sends it: replayed stage by stage.
      if (key === "POST /translate" && req.headers.accept?.includes("application/x-ndjson")) {
        res.writeHead(200, { "content-type": "application/x-ndjson" });
        const stages = translateStream(body);
        const next = () => {
          const stage = stages.shift();
          if (!stage) return res.end();
          setTimeout(() => {
            res.write(`${JSON.stringify(stage.line)}\n`);
            next();
          }, stage.delay);
        };
        return next();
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
    sizes.add(el.closest(".game-type") ? `${style.fontSize} in a game` : style.fontSize);
    fonts.add(style.fontFamily.split(",")[0].replaceAll('"', "").trim());
  }
  // The floating bar of a phone: whole above the dock, nothing in it cut off, and the page's last lines can be scrolled clear of it.
  const bars = window.__clashes();
  const dock = document.querySelector(".shadow-dock")?.getBoundingClientRect();
  const floor = dock?.height ? dock.top : innerHeight;
  for (const bar of document.querySelectorAll(".page-action, .block-action, .floating-bar, .path-bar")) {
    const { position } = getComputedStyle(bar);
    const box = bar.getBoundingClientRect();
    if (!["fixed", "sticky"].includes(position) || !box.height) continue;
    if (box.left < 0 || box.right > innerWidth) bars.push("wider than the screen");
    if (position === "sticky") continue;
    if (box.top < 0 || box.bottom > floor) bars.push("under the dock or off the screen");
    const room = [...document.querySelectorAll("main > div")].at(-1);
    if (parseFloat(getComputedStyle(room).paddingBottom) < innerHeight - box.top) bars.push("covers the end of the page");
  }
  // A long label in another language pushes a button out of its row, over the picture beside it.
  const spilled = [...document.querySelectorAll(".btn-primary, .btn-secondary")]
    .filter((button) => {
      const box = button.getBoundingClientRect();
      // A `display: contents` parent has no box of its own: the row is the first one above it that has.
      let parent = button.parentElement;
      while (getComputedStyle(parent).display === "contents") parent = parent.parentElement;
      const row = parent.getBoundingClientRect();
      return box.width > 0 && (box.left < row.left - 1 || box.right > row.right + 1);
    })
    .map((button) => button.textContent.trim());
  // Words of the interface that end in "…"; the learner's own (.own-line) may. Also what a screen reader is not read: the bar of the plan once lost its name that way.
  const cut = [...document.querySelectorAll("body :not(.own-line)")]
    .filter((el) => {
      const style = getComputedStyle(el);
      if (style.textOverflow !== "ellipsis" && style.webkitLineClamp === "none") return false;
      if (!el.textContent.trim() || !el.checkVisibility() || el.clientWidth < 2) return false;
      return el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
    })
    .map((el) => el.textContent.trim());
  // One explicit action on a screen: the filled buttons seen at once. A sheet is a screen of its own.
  const actions = [...document.querySelectorAll("main .btn-primary")]
    .filter((button) => {
      const box = button.getBoundingClientRect();
      return !button.closest("[role=dialog]") && button.checkVisibility() && box.bottom > 0 && box.top < floor;
    })
    .map((button) => button.textContent.trim() || button.getAttribute("aria-label"));
  const result = {
    bars,
    actions,
    spilled: [...new Set(spilled)],
    cut: [...new Set(cut)],
    overflowX: root.scrollWidth > root.clientWidth + 1 ? root.scrollWidth - root.clientWidth : 0,
    sizes: [...sizes].sort(),
    fonts: [...fonts],
    cls: Number(window.__cls.toFixed(4)),
    jumps: (window.__jumps ?? []).slice(0, 8),
    shifts: window.__shifts.filter((shift) => shift.value > 0.001).slice(0, 8),
  };
  window.__cls = 0;
  window.__shifts = [];
  window.__jumps = [];
  return result;
}

// Runs in the page, before it loads: names what floats or sticks (the bar of the Path, a page's buttons, the dock, the
// header, a message) and lies over something else that does. An open sheet or menu
// and a passing message cover the page on purpose.
function watchClashes() {
  window.__clashes = () => {
    const floating = [...document.querySelectorAll("body *")].filter((el) => {
      const style = getComputedStyle(el);
      if (!["fixed", "sticky"].includes(style.position) || style.visibility === "hidden") return false;
      const box = el.getBoundingClientRect();
      const seen = box.width > 0 && box.height > 0 && box.bottom > 0 && box.top < innerHeight;
      return seen && el.textContent.trim() && !el.closest("[role=dialog], [aria-hidden=true], [data-reka-popper-content-wrapper], .pointer-events-none[role=status]");
    });
    const name = (el) => `${el.tagName.toLowerCase()}.${String(el.className).split(" ").slice(0, 2).join(".")}`;
    return floating.flatMap((one, index) =>
      floating.slice(index + 1).flatMap((other) => {
        if (one.contains(other) || other.contains(one)) return [];
        const [a, b] = [one.getBoundingClientRect(), other.getBoundingClientRect()];
        const over = a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
        return over ? [`${name(one)} lies over ${name(other)}`] : [];
      }),
    );
  };
}

/** At the top, in the middle and at the end of the page: what sticks moves as the page scrolls. */
async function clashesWhileScrolling(page) {
  const found = [];
  for (const part of [0.5, 1, 0]) {
    await page.evaluate((to) => window.scrollTo({ top: to * document.documentElement.scrollHeight, behavior: "instant" }), part);
    await page.waitForTimeout(60);
    found.push(...(await page.evaluate(() => window.__clashes())));
  }
  return found;
}

// Runs in the page: WCAG AA for every visible text (4.5:1, 3:1 when large) and 3:1 for the edge of a control whose
// fill matches what it sits on, so only its border shows where it is (1.4.11). Backgrounds are composited up the tree;
// background images (gradients, washes) are ignored, so a text over a wash is checked against the colour beneath it.
function contrastChecks() {
  const parse = (c) => {
    // What a `color-mix` computes to: channels from 0 to 1.
    const mixed = c.match(/^color\(srgb ([^)]+)\)/);
    if (mixed) {
      const [r, g, b, a] = mixed[1].split(/[ /]+/).map(Number);
      return [r * 255, g * 255, b * 255, a ?? 1];
    }
    const m = c.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return [p[0], p[1], p[2], p[3] ?? 1];
  };
  const over = (f, b) => [0, 1, 2].map((i) => f[i] * f[3] + b[i] * (1 - f[3])).concat(1);
  const lum = (c) => {
    const v = c.slice(0, 3).map((x) => ((x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  };
  const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const backdrop = (el) => {
    const layers = [];
    for (let e = el; e; e = e.parentElement) {
      const c = parse(getComputedStyle(e).backgroundColor);
      if (c && c[3] > 0) layers.push(c);
      if (c && c[3] >= 1) break;
    }
    let base = [255, 255, 255, 1];
    for (const layer of layers.reverse()) base = over(layer, base);
    return base;
  };
  // Disabled and dimmed controls are exempt from 1.4.3 and 1.4.11.
  const skipped = (el) => {
    for (let e = el; e; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.display === "none" || s.visibility === "hidden" || Number(s.opacity) < 0.9) return true;
      if (e.matches("[aria-hidden=true], .sr-only, [disabled], [aria-disabled=true], .skeleton, .skeleton-on-muted")) return true;
    }
    const box = el.getBoundingClientRect();
    return box.width < 2 || box.height < 2;
  };
  const failures = [];
  for (const el of document.querySelectorAll("body *")) {
    if (el.closest("svg") || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || skipped(el)) continue;
    const style = getComputedStyle(el);
    const bg = backdrop(el);
    const r = ratio(over(parse(style.color), bg), bg);
    const size = parseFloat(style.fontSize);
    const need = size >= 24 || (Number(style.fontWeight) >= 700 && size >= 18.66) ? 3 : 4.5;
    if (r < need) failures.push(`text ${r.toFixed(2)}<${need} "${el.textContent.trim().slice(0, 30)}"`);
  }
  const controls = "input:not([type=checkbox]):not([type=radio]):not([type=hidden]), textarea, select, button, [role=combobox], a.btn-secondary, .choice";
  for (const el of document.querySelectorAll(controls)) {
    const style = getComputedStyle(el);
    if (skipped(el) || !parseFloat(style.borderTopWidth)) continue;
    const behind = backdrop(el.parentElement);
    const own = parse(style.backgroundColor);
    const fill = own && own[3] > 0 ? over(own, behind) : behind;
    if (ratio(fill, behind) >= 3) continue;
    const r = ratio(over(parse(style.borderTopColor), behind), behind);
    const name = (el.getAttribute("aria-label") || el.textContent || el.getAttribute("placeholder") || el.tagName).trim();
    if (r < 3) failures.push(`edge ${r.toFixed(2)}<3 "${name.slice(0, 30)}"`);
  }
  return [...new Set(failures)];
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

/**
 * Text on the translate card that moves from one frame to the next while no block is gliding open or shut: a jump
 * under the reader's eyes. Layout-shift scoring cannot tell the two apart — it counts a smooth glide (web-design.md,
 * "Appear and leave smoothly") as much as a jump. Page coordinates, so scrolling is not a jump.
 */
function watchJumps() {
  window.__jumps = [];
  let last = new Map();
  const tick = () => {
    const card = document.querySelector("article.card");
    if (card) {
      const gliding = document
        .getAnimations()
        .some((animation) => animation.playState === "running" && animation.transitionProperty === "grid-template-rows");
      const next = new Map();
      for (const el of card.querySelectorAll("*")) {
        // A placeholder holds the place of text of unknown length: it may slide while that text lands above it.
        if (el.children.length > 0 || el.closest("[aria-hidden=true], [data-placeholder]") || !el.textContent.trim()) continue;
        const box = el.getBoundingClientRect();
        const at = { x: box.left + window.scrollX, y: box.top + window.scrollY };
        next.set(el, at);
        const before = last.get(el);
        if (gliding || !before) continue;
        const dx = Math.round(at.x - before.x);
        const dy = Math.round(at.y - before.y);
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
          window.__jumps.push({ dx, dy, at: Math.round(performance.now()), text: el.textContent.trim().slice(0, 30) });
        }
      }
      last = next;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

async function settle(page) {
  await page.waitForLoadState("load");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(900);
}

// Runs in the page: what a child must see or tap, and what of it is cut off, covered or too small for a small finger.
function kidsStageChecks() {
  // A frame drawn outside the box covers a neighbour as well as the box does.
  const outlined = (el) => {
    const { left, top, right, bottom, width, height } = el.getBoundingClientRect();
    const { outlineStyle, outlineWidth, outlineOffset } = getComputedStyle(el);
    const by = outlineStyle === "none" ? 0 : Math.max(0, parseFloat(outlineWidth) + parseFloat(outlineOffset));
    return { left: left - by, top: top - by, right: right + by, bottom: bottom + by, width, height };
  };
  const parts = [...document.querySelectorAll("dialog :is(.tile, .piece:not(.used), .gap, .cue-picture, .monster, .sentence, .go:not(.invisible), .hold, .music, .goodnight, .sticker)")];
  const boxes = parts.map((el) => ({ name: el.classList.contains("word-tile") ? "word-tile" : el.classList[0], box: outlined(el) }));
  const problems = [];
  for (const el of document.querySelectorAll("dialog :is(.word-tile, .card-word, .piece, .sentence, .meet)")) {
    if (el.scrollWidth > el.clientWidth + 1) problems.push(`"${el.textContent.trim()}" does not fit its ${el.classList[0]}`);
  }
  for (const [i, { name, box }] of boxes.entries()) {
    const out = box.left < -1 || box.top < -1 || box.right > innerWidth + 1 || box.bottom > innerHeight + 1;
    if (out) problems.push(`${name} is off the screen`);
    if (name === "tile" && Math.min(box.width, box.height) < 88) problems.push(`${name} is only ${Math.round(box.width)}px`);
    if (/^(piece|word-tile)$/.test(name) && Math.min(box.width, box.height) < 60) problems.push(`${name} is only ${Math.round(box.width)}px`);
    for (const other of boxes.slice(i + 1)) {
      const covered = box.left < other.box.right - 2 && other.box.left < box.right - 2 && box.top < other.box.bottom - 2 && other.box.top < box.bottom - 2;
      if (covered) problems.push(`${name} covers ${other.name}`);
    }
  }
  return problems;
}

/** Plays kids lessons to the sticker, tapping every picture, and checks each screen on the way. */
async function kidsWalk(page, shot) {
  const problems = new Set();
  const seen = new Set();
  // Words with a game of pairs, letters with the widest card, the longest sentence, one with three pictures under it.
  // Then in writing: letters and long words to read, a review, seven words to put in order.
  // The review is the second lesson of a day with much to repeat; the last one is the third, after which the monster sleeps.
  const known = Object.fromEntries(["watermelon", "strawberry", "helicopter", "butterfly", "cat", "monkey"].map((id) => [id, { good: 1, due: 0 }]));
  const day = await page.evaluate(() => Math.floor((Date.now() / 60000 - new Date().getTimezoneOffset()) / 1440));
  const walks = [
    ...[0, 2, 4, 12].map((next) => ["pictures", next, 0]),
    ["words", 4, 0],
    ...[0, 4].map((next) => ["spelling", next, 0]),
    ["spelling", 5, 1],
    ["pictures", 1, 2],
  ];
  for (const [level, next, today] of walks) {
    const knowledge = level === "pictures" ? {} : known;
    await page.evaluate((saved) => localStorage.setItem("polyglot.kids", saved), JSON.stringify({ done: next, next, today, lastDay: today ? day : null, knowledge, unfinished: null, level, pull: 0 }));
    await page.reload();
    await page.locator("section .btn-primary").click();
    await page.locator("dialog :is(.tile, .piece, .sentence)").first().waitFor();
    const end = Date.now() + 60000;
    for (;;) {
      const state = await page.evaluate(() => {
        const has = (selector) => document.querySelector(`dialog ${selector}`) !== null;
        if (has(".goodnight")) return "asleep";
        if (has(".sticker")) return "won";
        if (has(".meet")) return "meet";
        if (has(".piece")) return document.querySelectorAll("dialog .cue-picture").length > 1 ? "arrange-words" : "arrange-letters";
        if (has(".word-tile")) return `find-word${document.querySelectorAll("dialog .word-tile").length}`;
        if (document.querySelectorAll("dialog .cards .right").length >= 4) return has(".written") ? "pairs-found-written" : "pairs-found";
        if (has(".written")) return document.querySelector("dialog .card-word") ? "pairs-word" : "pairs-written";
        if (has(".cards")) return "pairs";
        return `${has(".sentence") ? "build" : "find"}${document.querySelectorAll("dialog .choice-tile").length}`;
      });
      if (!seen.has(state)) {
        seen.add(state);
        // The entrance animation scales what is measured.
        await page.waitForTimeout(700);
        for (const problem of await page.evaluate(kidsStageChecks)) problems.add(`${state}: ${problem}`);
        await shot(state, false);
      }
      if (state === "won" || state === "asleep") break;
      if (Date.now() > end) throw new Error(`the kids lesson stopped at ${state}`);
      await page.evaluate(() => {
        const tiles = [...document.querySelectorAll("dialog :is(.tile:not(.right, .tried), .piece:not(.used))")];
        (document.querySelector("dialog .hint") ?? document.querySelector("dialog .meet ~ .go:not(.invisible)") ?? tiles[Math.floor(Math.random() * tiles.length)])?.click();
      });
      await page.waitForTimeout(100);
    }
  }
  for (const problem of await kidsWayOut(page, shot)) problems.add(problem);
  return [...problems];
}

/** Holds the cross with a finger that slides off it: the count must show clear of the finger, then the lesson closes. */
async function kidsWayOut(page, shot) {
  const problems = [];
  await page.evaluate(() => void (window.unhurried = true));
  const cross = await page.locator("dialog .hold").boundingBox();
  const [x, y] = [cross.x + cross.width / 2, cross.y + cross.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 10, y + 60);
  const count = await page.locator("dialog .countdown").boundingBox({ timeout: 1000 });
  const clear = count.y > cross.y + cross.height || count.x + count.width < cross.x;
  if (!clear) problems.push("the countdown is under the finger");
  await shot("hold", false);
  const left = await page.locator("dialog.stage").waitFor({ state: "detached", timeout: 4000 }).then(() => true, () => false);
  await page.mouse.up();
  if (!left) problems.push("holding the cross does not leave the lesson");
  return problems;
}

/** Runs in the page: the game is one card on it, whole between the header and the dock, with every sweet on its stage. */
function feedStageChecks() {
  const problems = [];
  const card = document.querySelector(".playing").getBoundingClientRect();
  const stage = document.querySelector(".playing .stage").getBoundingClientRect();
  const bar = (selector) => [...document.querySelectorAll(selector)].map((el) => el.getBoundingClientRect()).find((box) => box.height > 0);
  const top = bar("header")?.bottom ?? 0;
  const bottom = bar(".shadow-dock")?.top ?? innerHeight;
  if (card.top < top - 1) problems.push(`${Math.round(top - card.top)}px of the game is under the header`);
  if (card.bottom > bottom + 1) problems.push(`${Math.round(card.bottom - bottom)}px of the game is under the dock or off the screen`);
  if (document.querySelector(".playing").scrollWidth > card.width + 1) problems.push("the game is wider than its card");
  if (document.querySelector(".playing .fullness").clientWidth < 40) problems.push("the bar of how full the monster is has no room");
  const monster = document.querySelector(".playing .monster").getBoundingClientRect();
  if (Math.abs(monster.left + monster.right - stage.left - stage.right) > 2) problems.push("the monster is not in the middle");
  const next = document.querySelector(".playing .next")?.getBoundingClientRect();
  if (next && next.left < monster.right && next.right > monster.left && next.top < monster.bottom && next.bottom > monster.top) problems.push("the button covers the monster");
  for (const sweet of document.querySelectorAll(".playing .sweet")) {
    const box = sweet.getBoundingClientRect();
    if (box.left < stage.left - 1 || box.right > stage.right + 1 || box.bottom > stage.bottom + 1) problems.push(`"${sweet.textContent.trim()}" leaves the stage`);
  }
  return problems;
}

/** Starts "Feed the monster", then answers wrong, which brings the longest message and the button that goes on; then the same by ear. */
async function feedWalk(page, shot) {
  const problems = [];
  const check = async (state, playing = true) => {
    for (const problem of playing ? await page.evaluate(feedStageChecks) : []) problems.push(`${state}: ${problem}`);
    await shot(state, false);
  };
  await page.locator("section .btn-primary").first().click();
  await page.locator(".playing .sweet").first().waitFor();
  await page.waitForTimeout(600);
  await check("play");
  // The first order's right answer is the first option (fixtures.mjs).
  await page.keyboard.press("Digit2");
  await page.locator(".playing .next").waitFor();
  await page.waitForTimeout(400);
  await check("missed");
  await page.locator(".playing .status button").first().click();
  problems.push(...(await feedByEar(page, check)));
  return problems;
}

/**
 * The end of a word game: focus on its heading, and one link to the game that deals the words just missed. Followed, that
 * game asks the server for them.
 */
async function missedWordsWalk(page, check, to) {
  await check("done");
  if (!(await page.evaluate(() => document.activeElement?.matches("h2")))) throw new Error("the end of the game has no focus on its heading");
  const link = page.locator(`section a.btn-secondary[href="/learn/${to}/"][aria-describedby]`);
  const dealt = page.waitForRequest((request) => request.url().endsWith(`/api/games/${to}`));
  await link.click();
  const asked = (await dealt).postDataJSON();
  if (asked.again.length + asked.againStarters.length === 0) throw new Error("the next game was not asked for the missed words");
}

/** "Word snake" opened from the day's plan leads back to it; opened by itself, with every word skipped, on to the monster. */
async function snakeWalk(page, shot) {
  const check = stageChecker(page, shot);
  const skipAll = async () => {
    for (let left = 3; left > 0; left--) {
      await page.locator("section .card .btn-secondary").last().click();
      await page.locator("section .card .btn-primary").click();
    }
    await page.locator("section .page-action .btn-primary").waitFor();
  };
  await page.goto(`http://localhost:${PORT}${PAGES.snake}?path=de.review`);
  await page.locator("[role=grid], .card h2").first().waitFor();
  await skipAll();
  if ((await page.locator("section a.btn-secondary").getAttribute("href")) !== "/path/") throw new Error("no way back to the plan the game was opened from");
  await check("plan");
  await page.goto(`http://localhost:${PORT}${PAGES.snake}`);
  await page.locator(".card h2").first().waitFor();
  await skipAll();
  await missedWordsWalk(page, check, "feed");
  return check.stages;
}

/** On from the first miss of `feedWalk`: every order gets the same sweet until the game is over. */
async function feedEndWalk(page, shot) {
  const check = stageChecker(page, shot);
  const stage = page.locator(".playing");
  while ((await stage.count()) > 0) {
    const next = page.locator(".playing .next");
    if (await next.isVisible()) await next.click();
    else await page.keyboard.press("Digit1");
    await page.waitForTimeout(400);
  }
  await missedWordsWalk(page, check, "snake");
  return check.stages;
}

/** The same game by ear: the first word sounds, the second cannot be loaded and is shown in writing. */
async function feedByEar(page, check) {
  const problems = [];
  let asked = 0;
  await page.route(/\/audio/, (route) =>
    asked++ === 0 ? route.fulfill({ contentType: "audio/wav", body: silence(1.5) }) : route.fulfill({ status: 502, body: "{}" }),
  );
  const ways = page.locator("section .filter-chip:has(svg.lucide-headphones)");
  await ways.waitFor();
  await ways.click();
  if ((await ways.getAttribute("aria-pressed")) !== "true") problems.push("by ear: the choice is not shown as made");
  await check("way", false);
  await page.locator("section .btn-primary").first().click();
  await page.locator(".playing .sweet").first().waitFor();
  const height = () => page.locator(".playing .sweet").first().evaluate((el) => el.getBoundingClientRect().top);
  await page.waitForTimeout(500);
  const start = await height();
  await check("ear");
  const answer = await page.locator(".playing [lang=de]").count();
  if (answer > 0) problems.push("by ear: the word is in writing before it was answered");
  if (Math.abs((await height()) - start) > 1) problems.push("by ear: the sweets fall while the word is being said");
  await page.waitForTimeout(2500);
  // A low stage with long words has no way down to speak of.
  const room = await page.locator(".playing .stage").evaluate((el) => el.clientHeight);
  if (room >= 290 && (await height()) - start < 1) problems.push("by ear: the sweets do not fall after the word was said");
  await page.keyboard.press("Digit2");
  await page.locator(".playing .next").waitFor();
  await page.waitForTimeout(400);
  await check("ear-missed");
  await page.keyboard.press("Enter");
  await page.locator(".playing [lang=de]").waitFor();
  await page.waitForTimeout(400);
  await check("ear-written");
  await page.keyboard.press("Tab");
  if (!(await page.evaluate(() => document.activeElement.matches(".playing button[aria-busy]")))) problems.push("by ear: Tab does not lead from the order to the button that repeats it");
  return problems;
}

/** So many seconds of a WAV with nothing in it. */
function silence(seconds) {
  const rate = 8000;
  const wav = Buffer.alloc(44 + rate * seconds, 128);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + rate * seconds, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate, 28);
  wav.writeUInt16LE(1, 32);
  wav.writeUInt16LE(8, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(rate * seconds, 40);
  return wav;
}

/** The run's stage in the page: it fits between header and dock, and no word on it is cut off. */
function runStageChecks() {
  const problems = [];
  const stage = document.querySelector(".stage").getBoundingClientRect();
  // In a sheet its own edges count: the header and the dock lie under it.
  const sheet = document.querySelector(".stage").closest(".sheet")?.querySelector(".overflow-y-auto").getBoundingClientRect();
  const bar = (selector) => [...document.querySelectorAll(selector)].map((el) => el.getBoundingClientRect()).find((box) => box.height > 0);
  const top = sheet?.top ?? bar("header")?.bottom ?? 0;
  const bottom = sheet?.bottom ?? bar(".shadow-dock")?.top ?? innerHeight;
  if (stage.top < top - 1) problems.push(`${Math.round(top - stage.top)}px of the game is under the header`);
  if (stage.bottom > bottom + 1) problems.push(`${Math.round(stage.bottom - bottom)}px of the game is under the dock or off the screen`);
  const hud = document.querySelector(".stage .hud");
  if (hud && hud.getBoundingClientRect().height > stage.height * 0.55) problems.push("the texts cover more than half of the way");
  for (const el of document.querySelectorAll(".stage button, .stage p")) {
    if (el.textContent.trim() && el.scrollWidth > el.clientWidth + 1) problems.push(`"${el.textContent.trim()}" is cut off`);
    const box = el.getBoundingClientRect();
    if (box.width > 0 && (box.left < stage.left - 1 || box.right > stage.right + 1)) problems.push(`"${el.textContent.trim()}" leaves the stage`);
  }
  return problems;
}

/**
 * Runs by the phrase: the words at a gate, a hint, the pause. No mistake ends that run, and a whole one takes minutes: it is left,
 * and one with three lives goes without a single key to its end with the missed phrases.
 */
async function runWalk(page, shot) {
  const problems = [];
  const check = async (state) => {
    for (const problem of await page.evaluate(runStageChecks)) problems.push(`${state}: ${problem}`);
    await shot(state, false);
  };
  // The shop: what one coin more would buy, and Escape back to its button.
  await page.locator("section .btn-secondary").first().click();
  await page.locator("[role=dialog] li .btn-secondary").first().waitFor();
  await page.waitForTimeout(300);
  const shop = { ...(await page.evaluate(pageChecks)), contrast: await page.evaluate(contrastChecks) };
  const goods = await page.locator("[role=dialog] li").count();
  if (goods !== 3) problems.push(`shop: ${goods} things to buy, not three: a spare life is of no use without lives`);
  await shot("shop", false);
  await page.keyboard.press("Escape");
  await page.locator("[role=dialog]").waitFor({ state: "detached" });
  // One topic alone: the field with everything ticked, nothing ticked, then one.
  await page.locator("section .field[aria-haspopup=dialog]").click();
  const topics = page.locator("[role=dialog] input[type=checkbox]");
  await topics.first().waitFor();
  await page.waitForTimeout(300);
  const menu = { ...(await page.evaluate(pageChecks)), contrast: await page.evaluate(contrastChecks) };
  await shot("topics", false);
  await topics.first().click();
  if (await page.locator("section .btn-primary").first().isEnabled()) problems.push("topics: a run can begin with none");
  await page.waitForTimeout(300);
  await shot("none", false);
  await topics.nth(2).click();
  await page.keyboard.press("Escape");
  await page.locator("[role=dialog]").waitFor({ state: "detached" });
  const toWords = async () => {
    await page.locator("section .btn-primary").first().click();
    // Software rendering is slow, hence the long waits.
    await page.locator(".stage .hud").waitFor({ timeout: 60_000 });
    await page.locator(".stage .lanes:not([inert])").waitFor({ timeout: 90_000 });
    await page.waitForTimeout(400);
  };
  await toWords();
  if ((await page.locator(".stage .lives").count()) > 0) problems.push("words: hearts in a run without lives");
  await check("words");
  const way = await page.locator(".stage canvas").boundingBox();
  await page.mouse.click(way.x + way.width / 6, way.y + way.height * 0.9);
  if ((await page.locator(".stage [data-resume]").count()) > 0) problems.push("words: a tap on the way pauses the game");
  await page.locator(".stage .lane.chosen").first().waitFor();
  if ((await page.locator(".stage .lane").first().getAttribute("aria-pressed")) !== "true") problems.push("words: a tap on the way does not choose the word above it");
  await page.keyboard.press("KeyH");
  if ((await page.locator(".stage .lane[disabled]").count()) !== 1) problems.push("hint: no wrong word was taken away");
  await check("hint");
  await page.keyboard.press("KeyP");
  await page.locator(".stage .btn-primary").waitFor();
  await check("paused");
  await page.locator(".stage .btn-primary").click();
  await page.locator(".stage .hud button").first().click();
  await page.locator(".stage").waitFor({ state: "detached" });
  // The switches: no hurry, three lives, sound, host.
  await page.locator("section [role=switch]").nth(1).check();
  await shot("lives", false);
  await toWords();
  if ((await page.locator(".stage .lives").count()) !== 1) problems.push("three lives: no hearts to see");
  await check("hearts");
  await page.locator(".stage").waitFor({ state: "detached", timeout: 240_000 });
  await shot("done", false);
  return {
    problems,
    menu,
    shop,
    checks: await page.evaluate(pageChecks),
    contrast: [...menu.contrast, ...shop.contrast, ...(await page.evaluate(contrastChecks))],
  };
}

/**
 * Rides down the slope: the word to hold, a new pair, its tail, a question, its answer, the pause. A whole ride takes over
 * two minutes, so only a phone and a computer go down to the end.
 */
async function slopeWalk(page, shot, { theme, view }) {
  const problems = [];
  const check = async (state) => {
    for (const problem of await page.evaluate(runStageChecks)) problems.push(`${state}: ${problem}`);
    await shot(state, false);
  };
  if (theme === "dark") await page.locator(".choice").nth(1).click();
  // The hardest level has the longest words, and they must fit on a lantern.
  await page.locator("section .filter-chip").last().click();
  await page.locator("section .btn-primary").first().click();
  await page.locator(".stage .question .text-2xl").waitFor({ timeout: 30_000 });
  await check("head");
  await page.locator(".stage .question .text-xl").waitFor({ timeout: 30_000 });
  // Always jumping: new words are caught, and sooner or later a wrong one breaks the tail.
  const jumping = setInterval(() => {
    page.evaluate(() => document.querySelector(".stage .jump:not(.chosen, [inert] *)")?.click()).catch(() => undefined);
  }, 300);
  try {
    await page.waitForTimeout(3950);
    await check("new");
    await page.locator(".stage .try").waitFor({ timeout: 60_000 });
    await page.waitForTimeout(3000);
    await check("ask");
    await page.locator(".stage .mark").waitFor({ timeout: 30_000 });
    await check("answer");
    await page.keyboard.press("KeyP");
    await page.locator(".stage .btn-primary").waitFor();
    await check("paused");
    if (["390x844", "1440x900"].includes(view)) await page.locator(".stage .btn-primary").click();
    else await page.locator(".stage .btn-secondary").click();
    await page.locator(".stage").waitFor({ state: "detached", timeout: 400_000 });
  } finally {
    clearInterval(jumping);
  }
  await shot("done", false);
  return { problems, checks: await page.evaluate(pageChecks), contrast: await page.evaluate(contrastChecks) };
}

/** "Crack the code": a lock with words and its translations, the lock with digits, each tried and then opened, and the end of the game with its words to save. */
async function lockWalk(page, shot) {
  const states = {};
  const check = async (state) => {
    await page.waitForTimeout(600);
    states[state] = await inspect(page);
    await shot(state);
  };
  await page.locator("section .filter-chip").last().click();
  await page.locator("section .card > .page-action .btn-primary").click();
  const next = page.locator(".game .btn-primary");
  const seen = new Set();
  await next.waitFor();
  for (let left = 5; left > 0; left--) {
    const kind = (await page.locator(".game fieldset").count()) > 0 ? "words" : "digits";
    if (!seen.has(kind)) {
      seen.add(kind);
      // The last button of a clue translates it; the first one of a riddle's clue says it.
      await page.locator("ol li").first().locator(".btn-icon").last().click();
      if (kind === "words") {
        await check("words");
        await page.locator(".game .btn-secondary").first().click();
        for (const dial of [0, 1, 2]) await page.locator(".game fieldset").nth(dial).locator("label").last().click();
      } else for (const _ of [0, 1, 2]) await page.locator(".arrow").nth(1).click();
      await next.click();
      await check(`${kind}-tried`);
      if (kind === "words" && (await page.locator(".game .btn-secondary").count()) > 0) {
        const { locks, index } = await page.evaluate(() => JSON.parse(localStorage.getItem("polyglot.lock")));
        for (const [dial, word] of locks[index].code.entries()) await page.locator(".game fieldset").nth(dial).locator("label").nth(word).click();
        await next.click();
        await check("words-solved");
      }
    }
    // The last words may have been the right ones.
    const show = page.locator(".game .btn-secondary").last();
    if (await show.isVisible()) await show.click();
    if (left === 5) await check("open");
    await next.click();
  }
  // The words of the locks, each with its own Save.
  const save = page.locator("section .card li:has(.btn-icon)").last().locator("button").last();
  await save.click();
  if ((await save.getAttribute("aria-disabled")) !== "true") throw new Error("a word of the lock was not saved at the press");
  await check("done");
  return states;
}

/**
 * "Radio intercept": the search, a voice near, another voice taken for the wanted one, a wrong answer, a right one with a word saved, the answer shown, a wave without sound, the end.
 * The knob is turned by the finger, by the arrow keys and by its buttons in turn: each of them alone must reach every voice.
 */
async function radioWalk(page, shot) {
  const states = {};
  const check = async (state) => {
    await page.waitForTimeout(500);
    states[state] = await inspect(page);
    await shot(state);
  };
  const knob = page.locator(".game [role=slider]");
  const form = page.locator(".game form");
  const tiles = form.locator("[aria-labelledby=radio-task] button");
  const intercept = page.locator(".game .page-action .btn-primary");
  const isTuned = async () => !(await form.count()) && (await intercept.isEnabled());
  const ways = {
    buttons: async (up) => page.locator(".radio .key").nth(up ? 1 : 0).click(),
    keys: async (up) => knob.press(up ? "ArrowUp" : "ArrowDown"),
    finger: async (up) => {
      // Taking a shot scrolls the page.
      await knob.evaluate((dial) => dial.scrollIntoView({ block: "center" }));
      const box = await knob.boundingBox();
      const [x, y, r] = [box.x + box.width / 2, box.y + box.height / 2, box.width / 3];
      const turn = Math.PI / 12;
      await page.mouse.move(x + r, y);
      await page.mouse.down();
      await page.mouse.move(x + r * Math.cos(turn), y + r * Math.sin(turn) * (up ? 1 : -1), { steps: 3 });
      await page.mouse.up();
    },
  };
  const isNear = () => page.locator(".radio .level").evaluate((bar) => Number.parseFloat(bar.style.width));
  let sawWrong = false;
  /** From voice to voice, taking each for the wanted one, until it is. */
  const search = async (way, onNear) => {
    let up = true;
    for (let turns = 0; turns < 300; turns++) {
      if ((await isNear()) > 45 && onNear) {
        await onNear();
        onNear = undefined;
      }
      if (await isTuned()) {
        await intercept.click();
        if (await form.count()) return;
        if (await intercept.isEnabled()) throw new Error("radio: the same wrong voice can be taken twice");
        if (!(await knob.evaluate((dial) => dial === document.activeElement))) throw new Error("radio: the focus is lost after a wrong voice");
        if (!sawWrong) await check("wrong-voice");
        sawWrong = true;
      }
      const at = Number(await knob.getAttribute("aria-valuenow"));
      if (at >= 107.9) up = false;
      if (at <= 88.1) up = true;
      await ways[way](up);
    }
    throw new Error(`radio: ${way} never caught the wave`);
  };
  const answer = async () => {
    const shown = (await tiles.allTextContents()).map((text) => text.trim());
    const fits = (words) => {
      const left = [...shown];
      return words.every((word) => left.includes(word) && left.splice(left.indexOf(word), 1)) && left.length === 2;
    };
    const words = runPhrases.map((phrase) => phraseWords(fullPhrase(phrase))).find(fits);
    return words.reduce((order, word) => [...order, shown.findIndex((text, i) => text === word && !order.includes(i))], []);
  };
  const submit = form.locator("[type=submit]");
  const next = page.locator(".game .btn-primary");

  await page.locator("section > .card .btn-primary").click();
  await knob.waitFor();
  if (!(await knob.evaluate((dial) => dial === document.activeElement))) throw new Error("radio: the knob has no focus");
  const hidden = await page.evaluate(() =>
    ["#radio-clue h2", ".radio .glass", ".radio .knob", ".game .page-action button"].filter((part) => {
      const box = document.querySelector(part).getBoundingClientRect();
      return ![box.top + 4, box.bottom - 4].every((y) => document.elementFromPoint(box.x + box.width / 2, y)?.closest(part));
    }),
  );
  const isWider = await page.evaluate(() => {
    const [card, set] = [".game", ".radio"].map((part) => document.querySelector(part).getBoundingClientRect());
    return set.right > card.right || set.left < card.left;
  });
  if (isWider) throw new Error("radio: the receiver is wider than its card");
  if (hidden.length) throw new Error(`radio: covered or off the screen: ${hidden.join(", ")}`);
  await check("search");
  await search("finger", () => check("near"));
  await check("build");
  const order = await answer();
  const decoy = [...Array(await tiles.count()).keys()].find((i) => !order.includes(i));
  await tiles.nth(decoy).click();
  await tiles.nth(order[0]).click();
  await submit.click();
  await check("wrong");
  await form.locator(".line-through").click();
  for (const i of order.slice(1)) await tiles.nth(i).click();
  await submit.click();
  await next.waitFor();
  await page.locator(".game .filter-chip").first().click();
  await check("right");
  await next.click();

  await search("keys");
  await form.locator(".btn-secondary").click();
  await check("shown");
  await next.click();

  await page.locator(".game [role=switch]").click();
  await check("search-mute");
  await search("buttons");
  await check("build-mute");
  for (const i of await answer()) await tiles.nth(i).click();
  await submit.click();
  await next.click();
  for (let left = 3; left > 0; left--) {
    await search("keys");
    await form.locator(".btn-secondary").click();
    await next.click();
  }
  await page.locator("section > .card h3").waitFor();
  await check("done");
  return states;
}

/** Up to the limit, the last one in the learner's own words; full, no other can be pressed. */
async function chooseOwnTopic(place) {
  const pressed = place.locator("[role=group][aria-labelledby=path-topics-text] .filter-chip[aria-pressed=true]");
  while ((await pressed.count()) > 0) await pressed.first().click();
  for (const n of [1, 3, 5, 7]) await place.locator("[role=group][aria-labelledby=path-topics-text] .filter-chip").nth(n).click();
  await place.locator("#path-own-topic").fill("Gemeinschaftsproduktionsgesellschaften");
  await place.locator("#path-own-topic").press("Enter");
  if ((await pressed.count()) !== 5) throw new Error("the learner's own topic was not added");
  if (!(await place.locator("[role=group][aria-labelledby=path-topics-text] .filter-chip[aria-pressed=false]").first().isDisabled())) throw new Error("a sixth topic can be chosen");
}

/** A row of the plan that is folded away, opened. */
async function openPlanRow(page, id) {
  const row = page.locator(`#plan-${id}`);
  await row.waitFor({ state: "attached" });
  if ((await row.getAttribute("open")) === null) await row.locator("> summary").click();
  return row;
}

/** One of the plan's settings: its line in the unfolded list, then its sheet, the only one open. */
async function openPlanSetting(page, id) {
  await openPlanRow(page, "settings");
  await page.locator(`#plan-${id} > button`).click();
  const sheet = page.locator("[role=dialog]").last();
  await sheet.locator(".btn-primary").waitFor();
  if ((await page.locator("[role=dialog]").count()) !== 1) throw new Error("a sheet of the plan's settings lies over another");
  return sheet;
}

/** Closes the top sheet alone; the focus goes back to what opened it. */
async function closeTopSheet(page, opener, press) {
  const sheets = page.locator("[role=dialog]");
  const before = await sheets.count();
  await press();
  await page.waitForFunction((count) => document.querySelectorAll("[role=dialog]").length === count, before - 1, { timeout: 2000 });
  await page.waitForFunction((selector) => document.activeElement?.matches(selector), opener, { timeout: 2000 });
}

/** The page of the Ascent says what to do today and no more (owner, 2026-12-26: "very simple"): the day, then one card of short rows. */
async function staysSimple(page) {
  // A finished day has no main button: more is offered, not asked.
  const wrong = await page.evaluate((buttons) => {
    const cards = document.querySelectorAll("main .card");
    const rows = cards[1]?.children.length ?? 0;
    const open = document.querySelectorAll("main details[open]:not(#plan-together)").length;
    const main = document.querySelectorAll("main .btn-primary").length;
    return [cards.length !== 2 && `${cards.length} cards`, rows > 5 && `${rows} rows`, open > 0 && `${open} rows open`, main !== buttons && `${main} main buttons`].filter(Boolean);
  }, process.env.PATH_DONE === "1" ? 0 : 1);
  if (wrong.length) throw new Error(`the page of the Ascent is not simple: ${wrong.join(", ")}`);
}

/** Any part of the day still to do is begun from its own line, whose turn it is or not; the current one leads where the button does. */
async function partsLeadOn(page) {
  const rows = page.locator(".climb-body ol > li");
  const wrong = await rows.evaluateAll((items) => items.filter((item) => item.hasAttribute("data-done") === Boolean(item.querySelector("a"))).length);
  if (wrong) throw new Error(`${wrong} parts of the day cannot be begun from their line, or are done and still lead on`);
  const beside = await page.locator(".climb-body :is(a, button)").evaluateAll((all) => all.filter((one) => !one.closest("ol, .page-action")).length);
  if (beside && !process.env.PATH_DONE) throw new Error("something else to press stands beside the day's one button");
  const now = page.locator(".climb-body ol > li[aria-current=step] a");
  if ((await now.count()) && (await now.getAttribute("href")) !== (await page.locator(".climb-body .page-action a").getAttribute("href"))) throw new Error("the current line and the button lead to different places");
  const scene = rows.locator("a[href*='skill=']");
  if (!(await scene.count())) return;
  await scene.click();
  await page.waitForURL(/skill=/);
  await backLink(page, "/path/").click();
  await page.locator("#path-today").waitFor();
}

/** The one button of a finished day opens something that begins by itself, and something else the next time. */
async function randomLeadsOn(page) {
  const button = page.locator(".climb-body > .btn-secondary");
  const opened = [];
  for (let n = 0; n < 2; n++) {
    const href = await button.getAttribute("href");
    opened.push(href);
    await button.click();
    await page.waitForURL((url) => url.href.endsWith(href));
    await page.goto(`http://localhost:${PORT}${PAGES.path}`);
    await page.locator("#path-today").waitFor();
  }
  if (opened[0] === opened[1]) throw new Error(`the random activity is ${opened[0]} twice running`);
}

/** The owner kept pressing a list that is only text: an empty ring reads as a radio button, a filled round shape as a button. */
async function noFalseButtons(page) {
  const found = await page.locator("main li").evaluateAll((items) =>
    items
      .flatMap((item) => [item, ...item.querySelectorAll("*")])
      .filter((part) => {
        if (!part.checkVisibility()) return false;
        if (part.matches(".lucide-circle, .lucide-circle-check")) return true;
        // Said by someone, not offered: the bubbles of a talk.
        if (part.closest("a, button, label, summary, [data-talk]")) return false;
        const { backgroundColor, borderTopLeftRadius } = getComputedStyle(part);
        return part.textContent.trim() !== "" && backgroundColor !== "rgba(0, 0, 0, 0)" && Number.parseFloat(borderTopLeftRadius) > 8;
      })
      .map((part) => part.closest("li").textContent.trim()),
  );
  if (found.length > 0) throw new Error(`plain text looks like something to press: ${[...new Set(found)].join("; ")}`);
}

/** The plan (every row of it open), the topics, then the level test: a double tap must answer only one, back, the end. */
async function pathWalk(page, shot) {
  const states = {};
  const check = async (state) => {
    await page.waitForTimeout(400);
    states[state] = { ...(await page.evaluate(pageChecks)), contrast: await page.evaluate(contrastChecks) };
    // A shot of the whole page resizes the window, and a sheet plays its way in again.
    await shot(state, (await page.locator("[role=dialog]").count()) === 0);
  };
  await staysSimple(page);
  await check("today");
  await partsLeadOn(page);
  if (process.env.PATH_DONE === "1") await randomLeadsOn(page);
  // The learner's own words are behind the picture, and nowhere else.
  const picture = page.locator(".climb-view > button");
  await picture.click();
  const words = page.locator("[role=dialog] textarea");
  if (process.env.PATH_NOTE) await page.locator("[role=dialog] .btn-secondary").click();
  await check("note");
  await words.fill("Films without subtitles");
  await page.locator("[role=dialog] .btn-primary").click();
  await page.locator("[role=dialog]").waitFor({ state: "detached" });
  if (await page.locator("main").getByText("Films without subtitles").count()) throw new Error("the note to oneself shows unasked");
  await picture.click();
  await page.locator("[role=dialog]").getByText("Films without subtitles").waitFor();
  await check("note_kept");
  await page.keyboard.press("Escape");
  await page.locator("[role=dialog]").waitFor({ state: "detached" });
  await climbTogetherWalk(page, check);
  // The way from the steps to the level and the goal is one sheet, without the list of settings under it.
  const place = () => page.evaluate(() => [document.documentElement.scrollHeight, scrollY]);
  await (await openPlanRow(page, "steps")).locator("> div > button").click();
  const level = page.locator("#path-own-level");
  await level.waitFor();
  await check("level");
  const [named] = await Promise.all([
    page.waitForRequest((request) => request.method() === "PUT" && new URL(request.url()).pathname === "/api/path", { timeout: 5000 }),
    (async () => {
      await level.click();
      await page.locator("[role=option]").first().click();
    })(),
  ]);
  if (named.postDataJSON().level !== null) throw new Error("the level chosen was not sent");
  await closeTopSheet(page, "#plan-steps > div > button", () => page.keyboard.press("Escape"));
  await page.locator("#plan-steps > summary").click();
  // Only the short list unfolds on the page; each setting is one sheet over it, and nothing moves (owner, 2026-12-26).
  await openPlanRow(page, "settings");
  await page.locator("#plan-settings").scrollIntoViewIfNeeded();
  await check("settings");
  await page.locator("#plan-pace > button").scrollIntoViewIfNeeded();
  const before = await place();
  // Another time a day plans the day anew, at the tap and right under it.
  await openPlanSetting(page, "pace");
  if (`${await place()}` !== `${before}`) throw new Error("the page moved under its settings");
  const pace = page.locator("[aria-labelledby=path-minutes]");
  const planned = pace.locator("xpath=following-sibling::div").locator("li").first();
  await pace.locator("button").last().click();
  if (!(await planned.textContent()).includes("40")) throw new Error("the day was not planned anew for the new time");
  await noFalseButtons(page);
  // A refused save is told over the sheet, which hides the page's own message.
  await page.route(/\/api\/path(\?|$)/, (route) => (route.request().method() === "PUT" ? route.fulfill({ status: 500, json: {} }) : route.fallback()));
  await pace.locator("button").first().click();
  await page.locator("[role=status] .lucide-circle-alert").waitFor({ timeout: 3000 });
  await page.unroute(/\/api\/path(\?|$)/);
  await closeTopSheet(page, "#plan-pace > button", () => page.locator("[role=dialog]").last().locator(".btn-primary").click());
  // The reminders of the day's plan are set here too; which words come at the other times is not asked.
  const reminders = await openPlanSetting(page, "reminders");
  const enabled = reminders.locator("[role=switch]");
  await enabled.waitFor();
  if (await page.locator("#notif-type").count()) throw new Error("the Ascent asks which words to send");
  await check("reminders");
  await enabled.click();
  await page.locator("#study-tz").waitFor({ state: "detached", timeout: 1000 });
  await closeTopSheet(page, "#plan-reminders > button", () => page.keyboard.press("Escape"));
  const topics = await openPlanSetting(page, "topics");
  await chooseOwnTopic(topics);
  await check("topics");
  // Words typed and not added are kept, even when the sheet is left by Escape.
  const chosen = topics.locator(".filter-chip[aria-pressed=true]");
  await chosen.last().click();
  await page.locator("#path-own-topic").fill("Chess");
  await closeTopSheet(page, "#plan-topics > button", () => page.keyboard.press("Escape"));
  await openPlanSetting(page, "topics");
  if (!(await chosen.allTextContents()).some((name) => name.trim() === "Chess") || (await chosen.count()) !== 5) throw new Error("the topic typed was lost with the sheet");
  await closeTopSheet(page, "#plan-topics > button", () => page.keyboard.press("Escape"));
  await page.locator("#plan-settings > summary").click();
  const done = () => page.locator("[role=progressbar]").getAttribute("aria-valuenow");
  await page.locator(".filter-chip").nth(1).click();
  await page.locator("#path-where").waitFor();
  await check("where");
  await page.locator("[aria-labelledby=path-where] .choice").first().click();
  await page.locator("[role=progressbar]").waitFor();
  await page.locator("article.card .choice").first().waitFor();
  await check("question");
  await page.locator("article.card .choice").first().dblclick();
  await page.waitForTimeout(400);
  if ((await done()) !== "4") throw new Error("a double tap answered two questions");
  await page.locator("article.card .btn-icon").first().click();
  if ((await done()) !== "0") throw new Error("back did not take the answer back");
  for (let n = 0; n < 6; n++) {
    await page.waitForTimeout(400);
    await page.locator("article.card .choice").first().click();
  }
  await page.locator("[role=progressbar]").waitFor({ state: "detached" });
  // The fixture knows no plan for this language, so the way in starts over; the newcomer's walk sees the result.
  await page.reload();
  await page.locator(".filter-chip").first().click();
  await page.locator("#path-today").waitFor();
  // With every step taken the test is what is left, so its row stands open.
  await page.route(/\/api\/path(\?|$)/, async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    for (const { plan } of body.languages) for (const stage of plan?.stages ?? []) for (const skill of stage.skills) skill.done = true;
    await route.fulfill({ response, json: body });
  });
  await page.reload();
  await page.locator("#plan-steps[open] .btn-secondary").waitFor();
  await check("steps_done");
  await page.locator("#plan-steps[open] .btn-secondary").click();
  await page.locator("[role=progressbar]").waitFor();
  return states;
}

/** A friend is asked, shown as asked at once, and the learner goes on alone. The answers are held back: nothing may wait for them. */
async function climbTogetherWalk(page, check) {
  const card = page.locator("#plan-together");
  await card.locator("> div > .btn-secondary").click();
  const sheet = page.locator("[role=dialog]");
  const ask = sheet.locator("li button");
  await ask.waitFor();
  await check("together_sheet");
  let answer;
  const held = new Promise((resolve) => {
    answer = resolve;
  });
  await page.route("**/api/path/together/7", async (route) => {
    await held;
    await route.fallback();
  });
  await ask.click();
  if ((await ask.getAttribute("aria-disabled")) !== "true") throw new Error("a friend is not shown as asked at once");
  answer();
  await page.keyboard.press("Escape");
  await sheet.waitFor({ state: "detached" });
  await page.waitForFunction(() => document.querySelectorAll("#plan-together li").length === 1);
  await check("together_asked");
  await card.locator("li button").click();
  await page.locator("[role=menuitem]").click();
  await card.locator("li").waitFor({ state: "detached" });
  await page.waitForTimeout(300);
  if (!(await page.locator("#plan-together > summary").evaluate((row) => row === document.activeElement))) throw new Error("the focus is lost after going on alone");
  await check("together_none");
}

/** A skill played from its first line to the end, then the way on: a reload, the next skill, the browser's Back, the Path. */
async function pathSceneWalk(page, shot) {
  const check = stageChecker(page, shot);
  const title = page.locator("main h1");
  const skill = (await openPlanRow(page, "steps")).locator("li a").nth(2);
  const name = (await skill.locator("> span.min-w-0").textContent()).split(" – ")[0];
  await skill.click();
  await page.waitForURL("**/path/?lang=en&skill=*");
  if ((await title.textContent()) !== name) throw new Error("another skill opened than the one pressed");
  await noFalseButtons(page);
  await check("skill");
  await page.locator(".page-action .btn-primary").click();
  const lines = page.locator("ul[aria-live] > li");
  await lines.locator("[lang=en]").first().waitFor();
  await lines.locator("button").first().click();
  await page.locator("section details > summary").first().click();
  await check("begun");
  const box = page.locator("#scene-answer");
  for (const [index, line] of ["The heating is not work", "Could I have another room?", "Then I want my money back"].entries()) {
    await box.fill(line);
    await box.press("Enter");
    await lines.nth(index * 2 + 2).locator("[lang=en]").first().waitFor();
    if (index > 0) continue;
    await page.waitForTimeout(700);
    if (await box.evaluate((field) => field.getBoundingClientRect().top > innerHeight)) throw new Error("the answer box is out of sight after an answer");
    await check("answered");
    await page.reload();
    await box.waitFor();
    if ((await lines.count()) !== 3) throw new Error("a reload lost the scene");
  }
  const ending = page.locator("#scene-done");
  await ending.waitFor();
  await page.waitForTimeout(700);
  if (!(await ending.evaluate((heading) => document.activeElement === heading))) throw new Error("focus did not go to the end of the scene");
  await check("done");
  if ((await page.locator("[aria-labelledby=scene-done] .page-action a").getAttribute("href")) !== "/path/") throw new Error("with the day done the way on is not the plan");
  await page.locator("[aria-labelledby=scene-done] a[href*='skill=']").click();
  if ((await title.textContent()) === name) throw new Error("the next scene is the one just played");
  // The menu leads out of a scene too, though the page is the same.
  const menu = page.locator("aside a[href='/path/']");
  if (await menu.isVisible()) {
    await menu.click();
    await page.locator("#path-today").waitFor();
    await page.goBack();
    await page.locator("#scene-aims").waitFor();
  }
  await page.goBack();
  await ending.waitFor();
  await page.locator("main section > a[href='/path/']").click();
  await page.locator("#path-today").waitFor();
  return check.stages;
}

/** The Path's bar is in sight, and nothing that floats lies over it. */
async function pathBarClear(page, where) {
  await page.waitForTimeout(400);
  const wrong = await page.evaluate(() => {
    const bar = document.querySelector(".path-bar");
    const { top, bottom } = bar.getBoundingClientRect();
    const lost = getComputedStyle(bar).position !== "static" && (top < 0 || bottom > innerHeight);
    return [...(lost ? ["it is out of sight"] : []), ...window.__clashes()];
  });
  if (wrong.length) throw new Error(`the bar of the Path on ${where}: ${wrong.join(", ")}`);
}

/** The link above the title, once it leads to this address. */
const backLink = (page, href) => page.locator(`main section a[href="${href}"]:has(svg)`).first();

/** Every row shut and open, then the month before, which is the first and takes the focus. */
async function pathHistoryWalk(page, shot) {
  const check = stageChecker(page, shot);
  const rows = page.locator("main li details");
  await rows.first().waitFor();
  await noFalseButtons(page);
  await check("closed");
  for (const row of await rows.all()) await row.locator("summary").click();
  await noFalseButtons(page);
  await check("open");
  await page.locator("main button.btn-secondary").click();
  await page.locator("#month-2026-11").waitFor();
  if (!(await page.locator("#month-2026-11").evaluate((heading) => heading === document.activeElement))) throw new Error("the month loaded did not take the focus");
  if (await page.locator("main button.btn-secondary").count()) throw new Error("earlier than the beginning is offered");
  return check.stages;
}

/** A newcomer to the language takes a short route: no test, the length, the day, its words, the end, and on to the Ascent. */
async function pathShortWalk(page, shot) {
  const check = stageChecker(page, shot);
  const { languages } = await page.evaluate(() => fetch("/api/path").then((response) => response.json()));
  const [known] = languages;
  let plan = null;
  let chosen = null;
  const saved = [];
  await page.route(/\/api\/path(\?|$)/, async (route) => {
    if (route.request().method() === "PUT") {
      const patch = route.request().postDataJSON();
      saved.push(patch);
      if ("short" in patch) plan = { ...plan, short: patch.short && { days: patch.short, day: 1, over: false, practised: [] } };
    }
    await route.fulfill({ json: { languages: [{ ...known, level: plan && known.level, plan }] } });
  });
  await page.route("**/api/path/choice", (route) => {
    chosen = route.request().postDataJSON().on;
    return route.fulfill({ status: 204 });
  });
  await page.route("**/api/path/level", (route) => {
    plan = known.plan;
    return route.fulfill({ json: { status: "done", ...known.level } });
  });
  await page.route(ME, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), learnsByPath: chosen } });
  });
  const focused = async (id) => {
    await page.locator(`#${id}`).waitFor();
    await page.waitForFunction((heading) => document.activeElement?.id === heading, id, { timeout: 1000 });
  };
  // Without the Ascent its way is not offered, so the short route comes first.
  const ascent = HAS_ASCENT;
  const ways = page.locator("[aria-labelledby=path-choice] .choice");
  const wayOf = (n) => ways.nth(ascent ? n : n - 1);
  await page.reload();
  await wayOf(2).waitFor();
  if ((await ways.count()) !== (ascent ? 3 : 2)) throw new Error("not the ways this learner has");
  await check("choice");
  await wayOf(1).click();
  await page.locator("#path-where").waitFor();
  // The way chosen is kept while the level is found, whatever happens to the page.
  await page.reload();
  // Whoever answered already can think again before the level is known.
  await page.locator("main section > a[href='/path/']").click();
  await focused("path-choice");
  await wayOf(1).click();
  await page.locator("[aria-labelledby=path-where] .choice").nth(1).click();
  await focused("path-short");
  await check("length");
  await page.locator("[name=short-days]").first().focus();
  await page.keyboard.press("ArrowDown");
  if (!(await page.locator("[name=short-days]").nth(1).isChecked())) throw new Error("the arrows do not choose the length");
  await page.locator("[name=short-days]").nth(2).check();
  await check("length_30");
  await page.locator(".page-action .btn-primary").click();
  await focused("path-today");
  if (saved.at(-1)?.short !== 30) throw new Error("the length chosen was not saved");
  await staysSimple(page);
  await check("day");
  const settings = await openPlanSetting(page, "pace");
  if (await settings.locator("[role=combobox]:not(#path-own-level)").count()) throw new Error("a short route asks for a goal");
  await check("pace");
  // To think again and stay is no change.
  await settings.locator("button.btn-secondary").last().click();
  await focused("path-choice");
  await check("change");
  await page.locator("main section > a[href='/path/']").click();
  await focused("path-today");
  // The words of the day are those of its step, offered alone.
  const asked = page.waitForRequest("**/api/word-picker/sets");
  await page.goto(new URL("/learn/pick/?path=en.words", page.url()).href);
  const step = page.locator("main section > button.card");
  await step.waitFor();
  if (await page.locator("#pick-own, main section > ul button.card").count()) throw new Error("more than the day's step is offered");
  await check("words");
  await step.click();
  if (!(await asked).postDataJSON().skill) throw new Error("the words are not those of the day's step");
  const practised = plan.stages.flatMap(({ skills }) => skills).slice(0, 7).map(({ id, title }) => ({ id, title }));
  const tasks = plan.tasks.map((task) => ({ ...task, done: true, count: task.target }));
  plan = { ...plan, tasks, short: { days: 7, day: 4, over: false, practised } };
  await page.goto(new URL("/path/", page.url()).href);
  await page.locator("#path-today").waitFor();
  // Nothing of the Ascent is spoken of to whoever does not have it.
  const name = await page.locator("h1").first().textContent();
  const inMenu = await page.locator("nav a[href='/path/']").allTextContents();
  if (inMenu.some((label) => !label.includes(name.trim()))) throw new Error("the menu calls the page another name");
  await check("half_way");
  plan = { ...plan, short: { days: 7, day: 7, over: true, practised } };
  await page.reload();
  await page.locator("#path-over").waitFor();
  await noFalseButtons(page);
  await check("over");
  if (!ascent) {
    await page.locator("[aria-labelledby=path-over] .page-action .btn-primary").click();
    await focused("path-short");
    await page.reload();
    await page.locator("[aria-labelledby=path-over] .btn-secondary").click();
    await ways.first().waitFor();
    if (chosen !== false || (await ways.count()) !== 1) throw new Error("studying freely was not chosen");
    await check("free");
    return check.stages;
  }
  await page.locator("[aria-labelledby=path-over] .btn-secondary").click();
  await focused("path-short");
  await page.reload();
  await page.locator("[aria-labelledby=path-over] .page-action .btn-primary").click();
  await focused("path-level");
  if (saved.at(-1)?.short !== null) throw new Error("the Ascent did not end the short route");
  await check("ascent");
  return check.stages;
}

/** From one stage of the Path to the next by the bar alone, then back to the Path; the back link returns to the stage before. */
async function pathStageWalk(page, shot) {
  const states = {};
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await pathBarClear(page, "the review");
  await page.locator("article.card .btn-primary").first().click();
  await page.locator(".rating-grades").waitFor();
  await pathBarClear(page, "the grades");
  await shot("grades");
  // A word saved is counted at once, however late the save lands.
  await page.goto(new URL("/learn/pick/?path=en.words", page.url()).href);
  await page.locator("main ul button.card").first().click();
  await page.locator("section[aria-live] li").first().waitFor();
  // The plan has its words already: the page itself leads on, and what is left can still be saved beside it.
  await page.locator("main section[aria-live] .page-action a.btn-primary").waitFor();
  if (await page.locator(".path-bar").count()) throw new Error("two ways on once the plan has its words");
  await shot("words");
  const counted = page.waitForRequest((request) => request.method() === "GET" && new URL(request.url()).pathname === "/api/path", { timeout: 3000 });
  await page.locator("main section[aria-live] .page-action button").click();
  await counted;
  // Learning new words is the same page with other cards: only words never recalled.
  const unlearnt = page.waitForRequest((request) => /\/api\/review\/next\?(.*&)?unlearnt=1/.test(request.url()), { timeout: 5000 });
  await page.goto(new URL("/review/?path=en.learn", page.url()).href);
  await unlearnt;
  await page.locator("article.card .btn-primary").first().waitFor();
  await pathBarClear(page, "the words to learn");
  await shot("learn");
  await page.goto(new URL("/review/?path=en.review", page.url()).href);
  const bar = page.locator("main nav a[href*='path']");
  await bar.click();
  // The scene is played on the Path itself, so there is no bar over it.
  await page.waitForURL("**/path/?lang=en&skill=*");
  if (!(await page.evaluate(() => document.activeElement?.tagName === "MAIN"))) throw new Error("focus stayed on the stage left behind");
  await page.locator("#scene-aims").waitFor();
  if (await page.locator("main .path-bar").count()) throw new Error("the bar followed to the Path itself");
  await page.goBack();
  await page.waitForURL("**/review/?path=en.review");
  await bar.waitFor();
  return states;
}

/**
 * A whole day of the Ascent by the one button of each screen: the old words, the new ones saved and learnt, the scene. Left
 * half-way in the cards and among the new words, it goes on from there.
 */
async function pathDayWalk(page, shot) {
  const check = stageChecker(page, shot);
  const answers = (id) => new URL(id, page.url()).href;
  const { languages } = await page.evaluate(() => fetch("/api/path").then((response) => response.json()));
  const { card } = await page.evaluate(() => fetch("/api/review/next").then((response) => response.json()));
  const day = { review: 0, words: 0, learn: 0 };
  const TARGET = 2;
  const path = () => {
    const plan = { ...languages[0].plan, started: true };
    plan.tasks = [...Object.entries(day).map(([id, count]) => ({ id, count, target: TARGET, done: count >= TARGET })), { id: "practice", count: 0, target: 1, done: false }];
    return { languages: [{ ...languages[0], plan }] };
  };
  const decks = { learnt: [1, 2, 3], unlearnt: [11, 12, 13] };
  const deal = (deck, seen, limit = 2) => {
    const id = seen.length < limit ? decks[deck].find((one) => !seen.includes(one)) : undefined;
    return { card: id ? { ...card, entryId: id, front: { ...card.front, headword: `${deck}-${id}` } } : null, dueCount: 3 };
  };
  const asked = [];
  const langs = new Set();
  let sets = 0;
  await page.route(/\/api\/path(\?|$)/, (route) => route.fulfill({ json: path() }));
  await page.route(/\/api\/review\/next/, (route) => {
    const query = new URL(route.request().url()).searchParams;
    asked.push(query.get("seen") ?? "");
    langs.add(query.get("lang"));
    return route.fulfill({ json: deal(query.has("learnt") ? "learnt" : "unlearnt", (query.get("seen") ?? "").split(",").filter(Boolean).map(Number)) });
  });
  await page.route(/\/api\/review\/\d+(\?|$)/, (route) => {
    const { rating, seen, learnt, lang } = route.request().postDataJSON();
    langs.add(lang);
    const id = Number(new URL(route.request().url()).pathname.split("/").at(-1));
    const deck = learnt ? "learnt" : "unlearnt";
    if (learnt || rating !== "again") {
      day[learnt ? "review" : "learn"]++;
      decks[deck] = decks[deck].filter((one) => one !== id);
    }
    return route.fulfill({ json: { ...deal(deck, seen), stageUp: null } });
  });
  await page.route(/\/api\/word-picker\/sets/, (route) => {
    sets++;
    return route.fallback();
  });
  await page.route(/\/api\/word-picker\/runs\/.*save-all/, (route) => {
    day.words = TARGET;
    return route.fulfill({ json: { entries: [] } });
  });
  const bar = page.locator(".path-bar");
  const word = page.locator("article.card h2").first();
  const answer = async (grade) => {
    const before = await word.textContent();
    // A tap right after a grade is taken for the second of a double tap.
    await page.waitForTimeout(450);
    await page.locator("article.card .btn-primary").first().click();
    await page.waitForTimeout(450);
    await page.locator(".rating-grades button").nth(grade).click();
    await page.waitForFunction((was) => document.querySelector("article.card h2")?.textContent !== was, before);
  };
  const end = page.locator("main .card h2[tabindex='-1']");
  const on = page.locator("main .card .page-action a.btn-primary");

  await page.reload();
  await page.locator(".page-action .btn-primary").click();
  await page.waitForURL("**/review/?path=en.review");
  await word.waitFor();
  await check("review");
  await answer(0);
  await page.goto(answers("/dictionary/"));
  await bar.getByText("1").first().waitFor();
  await check("elsewhere");
  await bar.locator("a").click();
  await page.waitForURL("**/review/?path=en.review");
  await word.waitFor();
  if (asked.at(-1) !== "1") throw new Error("coming back to the cards, the learner gets those just answered");
  await answer(2);
  await on.waitFor();
  if (!(await end.evaluate((heading) => document.activeElement === heading))) throw new Error("focus did not go to the end of the stage");
  if (await bar.count()) throw new Error("two ways on at the end of a stage");
  await check("review_done");
  await on.click();

  await page.waitForURL("**/learn/pick/?path=en.words");
  await page.locator("main ul button.card").first().click();
  await page.locator("section[aria-live] li").first().waitFor();
  await page.goto(answers("/dictionary/"));
  await bar.locator("a").click();
  await page.locator("section[aria-live] li").first().waitFor();
  if (sets !== 1) throw new Error("coming back, the words were picked anew");
  await check("words");
  await page.locator("main section[aria-live] .page-action .btn-primary").click();
  // The same button now leads on, and it is the only one that does.
  const onward = page.locator("main section[aria-live] .page-action a.btn-primary");
  await onward.waitFor();
  if (await bar.count()) throw new Error("two ways on once the words are saved");
  await check("words_done");
  await onward.click();

  await page.waitForURL("**/review/?path=en.learn");
  await word.waitFor();
  // Two in a deal, one of them not known: the stage goes on by itself until two are.
  await answer(0);
  await answer(2);
  if (await on.count()) throw new Error("the stage ended before its words were learnt");
  await check("learn");
  await answer(2);
  await on.waitFor();
  await check("learn_done");
  await on.click();
  await page.waitForURL("**/path/?lang=en&skill=*");
  await page.locator("#scene-aims").waitFor();
  if ([...langs].join() !== "en") throw new Error(`the cards of the day were asked for in ${[...langs].join()}, not in the language of the plan`);
  return check.stages;
}

/** English is not the main language here (the settings and the ready-made topics begin with German), and the learner is on its plan. */
async function pathLangsWalk(page, shot) {
  const check = stageChecker(page, shot);
  const open = (href) => page.goto(new URL(href, page.url()).href);
  const expect = (what, found, wanted) => {
    if (found !== wanted) throw new Error(`${what}: ${found}, not ${wanted}`);
  };
  const { languages } = await page.evaluate(() => fetch("/api/path").then((response) => response.json()));
  const { card } = await page.evaluate(() => fetch("/api/review/next").then((response) => response.json()));
  const { plan, level } = languages.find((item) => item.plan);
  await page.route(/\/api\/path(\?|$)/, (route) =>
    route.fulfill({ json: { languages: ["de", "en"].map((lang) => ({ lang, level, tested: true, opensAt: null, plan })) } }),
  );
  const pressed = async () => (await page.locator("main button[aria-pressed=true]").first().textContent()).trim();

  // A reminder names the language it calls to; the address then lets the learner choose another.
  await page.evaluate(() => localStorage.setItem("web.path.lang", "de"));
  await open("/path/");
  await page.locator("#path-today").waitFor();
  const german = await pressed();
  await open("/path/?lang=en");
  await page.locator("#path-today").waitFor();
  const english = await pressed();
  if (english === german) throw new Error("the plan opened is not the one of the reminder");
  expect("the address of the plan", new URL(page.url()).search, "");
  await page.locator("main button[aria-pressed=false]").first().click();
  await page.reload();
  await page.locator("#path-today").waitFor();
  expect("the plan after a reload", await pressed(), german);
  await open("/path/?lang=en");
  await page.locator("#path-today").waitFor();
  await check("plan");

  // A word saved in the learner's own language is asked for in the plan's one; the other is folded below the grades.
  const { sourceLang, details } = card.detail;
  const [first] = details;
  const native = await page.evaluate(() => fetch("/api/settings").then((response) => response.json())).then((all) => all.nativeLang ?? all.settings?.nativeLang);
  if (!native || native === sourceLang) throw new Error("the fixtures have no learner's own language apart from the card's");
  const saved = { ...card, detail: { ...card.detail, sourceLang: native, details: ["de", "en"].map((lang) => ({ ...first, lang, text: `in-${lang}` })) } };
  await page.route(/\/api\/review\/next/, (route) => route.fulfill({ json: { card: saved, dueCount: 1 } }));
  await open("/review/?path=en.review");
  await page.locator("article.card .btn-primary").first().click();
  await page.locator(".rating-grades").waitFor();
  if (await page.getByText("in-de", { exact: true }).isVisible()) throw new Error("another language than the plan's stands open on the card");
  await openFolds(page);
  const order = await page.locator("article.card").evaluate((box) => {
    const at = (text) => [...box.querySelectorAll("*")].find((one) => one.children.length === 0 && one.textContent.trim() === text)?.getBoundingClientRect().top;
    return [at("in-en"), box.querySelector(".rating-anchor").getBoundingClientRect().top, at("in-de")];
  });
  if (order.some((top) => top === undefined) || order[0] > order[1] || order[1] > order[2]) throw new Error(`the answer is not the language of the plan, then the grades, then the other one: ${order}`);
  await check("card");

  // Words picked past the plan still count for it.
  await open("/learn/pick/");
  await page.locator("main ul button.card").first().waitFor();
  const [asked] = await Promise.all([page.waitForRequest(/\/api\/word-picker\/sets/), page.locator("main ul button.card").first().click()]);
  expect("the words picked from the menu", asked.postDataJSON().lang, "en");

  // What a finished day opens.
  for (const [href, api] of [["snake", "games/snake"], ["feed", "games/feed"], ["explain", "games/explain"], ["expressions", "expressions"]]) {
    const [sent] = await Promise.all([page.waitForRequest((request) => new URL(request.url()).pathname === `/api/${api}`), open(`/learn/${href}/?lang=en`)]);
    const body = sent.postDataJSON();
    expect(href, body.language ?? body.lang, "en");
  }
  const [rules] = await Promise.all([page.waitForRequest((request) => new URL(request.url()).pathname === "/api/rules"), open("/learn/rules/?lang=en")]);
  expect("rules", new URL(rules.url()).searchParams.get("lang"), "en");
  await open("/learn/lock/?lang=en");
  await page.locator("main .btn-primary").first().click();
  // Not the story's own line: the lock with digits has none.
  await page.locator("main [lang=en]").first().waitFor();
  return check.stages;
}

/** The list with all topics open; the way back from a topic to the list, and to another page when it was opened from there. */
async function rulesWalk(page, shot) {
  await page.locator("details summary").click();
  await page.waitForTimeout(300);
  await shot("all");
  const states = { all: { ...(await page.evaluate(pageChecks)), contrast: await page.evaluate(contrastChecks) } };
  await page.locator("details a").first().click();
  await page.locator("table").waitFor();
  await page.goBack();
  await page.locator("details summary").waitFor();
  // Opened directly: the section above. Two steps inside the page later it still is.
  await backLink(page, "/learn/").waitFor();
  await page.goto(new URL("/dictionary/?sort=alpha", page.url()).href);
  await page.locator("h1.page-title").waitFor();
  await page.evaluate((to) => window.location.assign(to), PAGES.rulesTopic);
  await page.locator("table").waitFor();
  await shot("from-dictionary");
  await page.reload();
  await backLink(page, "/dictionary/?sort=alpha").click();
  await page.waitForURL("**/dictionary/?sort=alpha");
  return states;
}

/** A round of memes: one in the wrong language, then described and a word saved, one explained instead, one described, the end. */
async function memesWalk(page, shot) {
  const check = stageChecker(page, shot);
  const box = page.locator("#meme-input");
  const next = page.locator("article.card .page-action .btn-primary");
  const tell = async (text) => {
    await box.fill(text);
    await box.press("Enter");
  };
  await page.waitForFunction(() => document.querySelector("figure img")?.naturalWidth > 0);
  await tell("Кот хочет есть");
  await page.locator("article.card [role=status]").last().waitFor();
  await check("otherLanguage");
  if ((await box.inputValue()) === "") throw new Error("a text that was not judged left the box");
  await tell("The animal look funny because it is very sad.");
  await next.waitFor();
  if (!(await next.evaluate((button) => button === document.activeElement))) throw new Error("focus did not move to Next");
  await page.locator("[role=status] li button").first().click();
  await check("answered");
  await next.click();
  await page.locator("article.card .btn-secondary:has(.lucide-lightbulb)").click();
  await next.waitFor();
  if (!(await next.evaluate((button) => button === document.activeElement))) throw new Error("focus did not move to Next");
  if (await box.count()) throw new Error("the box stayed beside the meaning");
  await check("meaning");
  await next.click();
  await check("third");
  await tell("It is a funny picture.");
  await next.click();
  await page.locator("section .card ul li").first().waitFor();
  await check("end");
  return check.stages;
}

/** A whole lesson: each kind of exercise asked and answered, a miss that comes back, one's own phrase, the end. */
async function lessonWalk(page, shot) {
  const states = {};
  const check = async (state) => {
    await page.waitForTimeout(400);
    states[state] = { ...(await page.evaluate(pageChecks)), contrast: await page.evaluate(contrastChecks) };
    await shot(state);
  };
  const next = page.locator("article.card .page-action .btn-primary");
  const seen = new Set();
  for (let left = 40; left > 0; left--) {
    await page.waitForTimeout(380);
    const form = page.locator("article.card form");
    if ((await form.count()) === 0) {
      if (await page.locator("article.card textarea").count()) {
        await page.locator("article.card textarea").fill("I was reading when the lights went out.");
        await check("own");
        await next.click();
        await check("compared");
        await next.click();
        await page.locator("article.card textarea").waitFor({ state: "detached" });
        await check("end");
        return states;
      }
      await check("rule");
      await next.click();
      continue;
    }
    const kind = (await form.locator("fieldset").count()) ? "sort" : (await form.locator("input[type=text]").count()) ? "text" : (await form.locator(".filter-chip").count()) ? "order" : "choose";
    const first = !seen.has(kind);
    seen.add(kind);
    if (first) await check(kind);
    const place = () => next.evaluate((el) => el.getBoundingClientRect().top + (getComputedStyle(el.parentElement).position === "fixed" ? 0 : scrollY));
    const button = (await next.count()) ? await place() : null;
    if (kind === "choose") await form.locator(".choice").first().dblclick();
    if (kind === "text") {
      await form.locator("input[type=text]").fill("something else");
      await form.locator("input[type=text]").press("Enter");
    }
    if (kind === "order") for (const tile of await form.locator("[aria-labelledby] .filter-chip").all()) await tile.click();
    if (kind === "sort") for (const row of await form.locator("fieldset").all()) await row.locator("label").first().click();
    if (kind === "order" || kind === "sort") await next.dblclick();
    await form.locator("[id].rounded-2xl").waitFor();
    if (first) await check(`${kind}-answered`);
    const after = await place();
    if (button !== null && Math.abs(button - after) > 1) throw new Error(`the button moved by ${after - button}px once a "${kind}" was answered`);
    await page.waitForTimeout(400);
    const hidden = await page.evaluate(() => {
      const said = document.querySelector("article.card form [id].rounded-2xl").getBoundingClientRect();
      const bar = document.querySelector(".page-action");
      return said.bottom > (getComputedStyle(bar).position === "fixed" ? bar.getBoundingClientRect().top : innerHeight) + 1 && said.top > 80;
    });
    if (hidden) throw new Error(`what is said about a "${kind}" answer is under the button or off the screen`);
    if (!(await next.evaluate((el) => el === document.activeElement))) throw new Error("the focus is not on Next after an answer");
    await page.waitForTimeout(380);
    await next.click();
  }
  throw new Error("the lesson has no end");
}

/** "Send to a friend" from a word: whom to pick, then the link for someone new, then the same with no friends at all. */
async function shareWalk(page, shot) {
  const states = {};
  const check = async (state) => {
    await page.waitForTimeout(400);
    states[state] = { ...(await page.evaluate(pageChecks)), contrast: await page.evaluate(contrastChecks) };
    await shot(state, false);
  };
  const open = async () => {
    // On a narrow card the button folds into the "more" menu.
    const button = page.locator(".btn-icon:has(.lucide-send)").first();
    if (await button.isVisible()) return button.click();
    await page.locator(".btn-icon:has(.lucide-ellipsis)").first().click();
    await page.locator("[role=menuitem]:has(.lucide-send)").click();
  };
  await open();
  await page.locator("[role=dialog] li").first().waitFor();
  await check("pick");
  await page.locator("[role=dialog] .btn-secondary:has(.lucide-link-2)").click();
  await page.locator("[role=dialog] a[href^=mailto]").waitFor();
  await check("link");
  await page.route("**/api/friends", (route) => route.fulfill({ json: { items: [] } }));
  await page.keyboard.press("Escape");
  await page.locator("[role=dialog]").waitFor({ state: "detached" });
  await open();
  await page.locator("[role=dialog] a[href='/friends/']").waitFor();
  await page.locator("[role=dialog] a[href^=mailto]").waitFor();
  await check("nobody");
  return states;
}

/**
 * The scenarios of a tall popover (web-design.md, "Scenarios to try on every UI change"), on an open emoji picker.
 * They throw, so a broken one is a FAILED line in the summary.
 */
async function pickerScenarios(page, check) {
  const picker = page.locator(".menu:has(input[type=search])");
  const search = picker.locator("input[type=search]");
  const expect = (truth, problem) => {
    if (!truth) throw new Error(`emoji picker: ${problem}`);
  };
  const staysVisible = async (when) => {
    await page.waitForTimeout(300);
    const box = await picker.boundingBox();
    const seen = await page.evaluate(() => {
      const { width, height, offsetTop } = visualViewport;
      return { width, top: offsetTop, bottom: offsetTop + height };
    });
    const inside = box.x >= 0 && box.x + box.width <= seen.width && box.y >= seen.top && box.y + box.height <= seen.bottom;
    expect(inside, `leaves the visible screen ${when}: ${JSON.stringify({ box, seen })}`);
    const covered = await picker.locator("[data-group] button").first().evaluate((el) => {
      const { left, top, width, height } = el.getBoundingClientRect();
      return !el.contains(document.elementFromPoint(left + width / 2, top + height / 2));
    });
    expect(!covered, `its first emoji cannot be tapped ${when}`);
  };
  /** An iPhone's keyboard: what is visible shrinks and may slide down, the page keeps its size. */
  const keyboard = (share, offsetTop) =>
    page.evaluate(
      ([share, offsetTop]) => {
        Object.defineProperty(visualViewport, "height", { value: Math.round(innerHeight * share), configurable: true });
        Object.defineProperty(visualViewport, "offsetTop", { value: offsetTop, configurable: true });
        visualViewport.dispatchEvent(new Event("resize"));
      },
      [share, offsetTop],
    );

  await staysVisible("on opening");
  const byFinger = await page.evaluate(() => matchMedia("(pointer: coarse)").matches);
  const typing = await search.evaluate((el) => el === document.activeElement);
  expect(!(byFinger && typing), "brings the phone's keyboard up by itself");
  expect(await picker.evaluate((el) => el.contains(document.activeElement)), "does not take the focus");

  const before = await search.boundingBox();
  await search.fill("🦊");
  await check("found");
  expect((await search.boundingBox()).y === before.y, "moves while searching");
  await search.fill("qqqq");
  await picker.locator("[role=status]").waitFor();
  await check("nothing");
  await search.fill("");

  await keyboard(0.6, 0);
  await staysVisible("over the keyboard");
  await check("keyboard");
  await keyboard(0.6, 60);
  await staysVisible("over the keyboard, the page slid under it");
  await keyboard(1, 0);
  await staysVisible("after the keyboard is gone");
}

const walkStates = (page, shot) => {
  const states = {};
  const check = async (state) => {
    await page.waitForTimeout(300);
    states[state] = await inspect(page);
    await shot(state, false);
  };
  return { states, check };
};

/** Naming a new dictionary: the emoji grid, its last group, the scenarios of a popover, and an emoji chosen. */
async function iconsWalk(page, shot) {
  const { states, check } = walkStates(page, shot);
  await page.locator("main button[aria-haspopup=menu]:has(.lucide-chevron-down)").first().click();
  await page.locator("[role=menuitem]:has(.lucide-plus)").last().click();
  const button = page.locator("[role=dialog] button[aria-haspopup=dialog]");
  await button.click();
  const grid = page.locator("[data-group]");
  await grid.first().waitFor();
  await check("grid");
  await pickerScenarios(page, check);
  const groups = page.locator("nav:has(+ * [data-group]) button");
  // A phone on its side has no room for the bar of groups.
  if (await groups.last().isVisible()) await groups.last().click();
  else await grid.last().scrollIntoViewIfNeeded();
  await check("flags");
  // Escape closes the picker first and leaves the sheet.
  await page.keyboard.press("Escape");
  await grid.first().waitFor({ state: "detached" });
  await button.click();
  await page.locator("[data-group] button").nth(1).click();
  await grid.first().waitFor({ state: "detached" });
  if ((await button.innerText()).trim() !== "📖") throw new Error("the chosen emoji is not on the button");
  return states;
}

/** A reaction to a friend's word: the quick five, then every emoji behind "+". */
async function reactionWalk(page, shot) {
  const { states, check } = walkStates(page, shot);
  await page.locator("main ol button[aria-haspopup=dialog]").last().click();
  await check("quick");
  await page.locator(".menu button:has(.lucide-plus)").click();
  await page.locator("[data-group]").first().waitFor();
  await pickerScenarios(page, check);
  return states;
}

/** A newcomer: the first steps stand on top, the monster is still the app's. */
async function asNewcomer(context) {
  let setupDone = false;
  let level = null;
  let chosen = null;
  let picked = false;
  await context.route("**/api/path/choice", (route) => {
    chosen = route.request().postDataJSON().on;
    return route.fallback();
  });
  await context.route("**/api/onboarding/complete", (route) => {
    setupDone = true;
    return route.fallback();
  });
  await context.route("**/api/word-picker/sets", (route) => {
    picked = true;
    return route.fallback();
  });
  await context.route("**/api/path/level", (route) => {
    if (route.request().postDataJSON().answers.length >= 6) level = "found";
    return route.fallback();
  });
  // No level until the test is taken.
  await context.route(/\/api\/path(\?|$)/, async (route) => {
    const response = await route.fetch();
    const path = await response.json();
    const untested = path.languages.map((item) => ({ ...item, level: null, plan: null }));
    await route.fulfill({ response, json: level ? path : { ...path, languages: untested } });
  });
  await context.route(ME, async (route) => {
    const response = await route.fetch();
    const me = await response.json();
    await route.fulfill({ response, json: { ...me, learnsByPath: chosen, firstSteps: { setupDone, picked, levelTested: chosen === false ? null : level !== null, planBegun: chosen !== null }, profile: { nickname: "Bublik", monster: DEFAULT_MONSTER } } });
  });
  await context.route("**/api/profile", (route) => route.fulfill({ json: route.request().postDataJSON() }));
  // The reminders were never set up.
  await context.route("**/api/settings", async (route) => {
    const response = await route.fetch();
    const settings = await response.json();
    await route.fulfill({ response, json: { ...settings, notifications: { ...settings.notifications, times: [], timezone: "UTC" } } });
  });
}

/** Everything is due at once: one banner stands at a time, and an invitation answered leaves its place empty until the next visit. */
async function bannersWalk(page, shot) {
  const check = stageChecker(page, (name) => shot(name, false));
  const due = { newRewards: ["fox", "team_squad"], firstSteps: { setupDone: true, picked: false, levelTested: false, planBegun: false }, offersLevelTest: true, installOfferDue: true, learnsByPath: null };
  await page.route(ME, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), ...due } });
  });
  await page.route("**/api/rewards/seen", (route) => {
    due.newRewards = [];
    return route.fulfill({ status: 204 });
  });
  const banner = page.locator("[data-banner]");
  const stands = async (id) => {
    await page
      .waitForFunction((name) => document.querySelector("[data-banner]")?.dataset.banner === name, id, { timeout: 5000 })
      .catch(async () => Promise.reject(new Error(`no ${id} but ${await banner.first().getAttribute("data-banner")}`)));
    await page.waitForTimeout(400);
    const all = await banner.evaluateAll((boxes) => boxes.map((box) => box.dataset.banner));
    if (all.length !== 1 || all[0] !== id) throw new Error(`not one banner but ${all.join(", ")}`);
    await check(id);
  };
  const close = async () => {
    await banner.locator("button[aria-label]").last().click();
    if (!(await page.evaluate(() => document.activeElement === document.querySelector("main")))) throw new Error("the focus was lost with the banner");
  };
  const visit = async () => {
    await page.reload();
    await settle(page);
    // Chrome's own install window, which the engine here never offers.
    await page.evaluate(() => dispatchEvent(new Event("beforeinstallprompt", { cancelable: true })));
  };
  await page.evaluate(() => {
    for (const key of ["web.banner.seen", "web.firstSteps.hidden", "web.levelOffer.hidden"]) localStorage.removeItem(key);
    localStorage.setItem("web.secondWay", "1");
  });
  await visit();
  await stands("reward");
  await page.context().setOffline(true);
  await stands("offline");
  await page.context().setOffline(false);
  await stands("reward");
  await close();
  await stands("second-way");
  await close();
  await stands("steps");
  // An older account has no first steps: the invitation to a route is the first one it gets.
  due.firstSteps = null;
  await visit();
  // This visit drew the steps it remembered: nothing jumps into their place once the answer says there are none.
  await stands("beta");
  await visit();
  await stands("route");
  await close();
  await stands("beta");
  await visit();
  await stands("install");
  await close();
  await stands("beta");
  // Passed by on three days, it rests.
  due.offersLevelTest = true;
  await page.evaluate(() => {
    localStorage.removeItem("web.levelOffer.hidden");
    localStorage.setItem("web.banner.seen", JSON.stringify({ route: { days: 3, at: Date.now() - 864e5 } }));
  });
  await visit();
  await stands("beta");
  await page.evaluate(() => localStorage.setItem("web.banner.seen", JSON.stringify({ route: { days: 3, at: Date.now() - 8 * 864e5 } })));
  await visit();
  await stands("route");
  // Its button is the answer: the page asks what a route needs, and nothing is chosen by a tap on a banner.
  let chosen = false;
  await page.route("**/api/path/choice", (route) => {
    chosen = true;
    return route.fulfill({ status: 204 });
  });
  await banner.locator("a").click();
  await page.locator(HAS_ASCENT ? "h1" : "#path-short, #path-where").first().waitFor();
  if (chosen) throw new Error("opening the invitation chose a route");
  await check("opened");
  return check.stages;
}

/** The stages of `stepsWalk` in the sheet of a step, which is as long as its content while the screen has room. */
const STEP_SHEETS = new Set(["sheet", "pick", "choice", "where", "level", "level_done", "topics", "length", "plan", "setup", "setup_snake", "setup_run", "setup_done"]);

/** Every step opens in a sheet over the page: closing it brings the learner back, and what was done is ticked. */
async function stepsWalk(page, shot) {
  const steps = page.locator("#first-steps");
  const sheet = page.locator("[role=dialog]");
  const check = stageChecker(page, async (name) => {
    await shot(name, false);
    if (!STEP_SHEETS.has(name)) return;
    const { hidden, spare } = await sheet.evaluate((panel) => {
      const body = panel.querySelector(".overflow-y-auto");
      return { hidden: body.scrollHeight - body.clientHeight, spare: innerHeight - panel.offsetHeight };
    });
    if (hidden > 1 && spare > 64) throw new Error(`steps: ${hidden}px of "${name}" are cut off in the sheet with ${spare}px of the screen free`);
  });
  const open = async () => {
    await steps.click();
    await sheet.locator("li button").last().click();
    await sheet.locator("form").waitFor();
  };
  const left = async () => Number(await steps.locator("span[aria-hidden]").textContent());
  const before = await left();
  await check("banner");
  const focusOnSteps = () => steps.evaluate((button) => button === document.activeElement);
  /** The sheet closes, by its button or by Escape, and the learner is where they were. */
  const back = async (button, from) => {
    if (button) await button.click();
    else await page.keyboard.press("Escape");
    await sheet.waitFor({ state: "detached" });
    if (!page.url().endsWith("/translate/")) throw new Error(`${from} left the page`);
    if (!(await focusOnSteps())) throw new Error(`focus did not return after ${from}`);
  };
  await open();
  await check("sheet");
  await page.keyboard.press("Escape");
  await sheet.waitFor({ state: "detached" });
  if (!(await focusOnSteps())) throw new Error("focus did not return to the first steps");
  await open();
  await sheet.locator("fieldset label").nth(2).click();
  await sheet.locator("#nickname").scrollIntoViewIfNeeded();
  await check("sheet_name");
  await sheet.locator(".overflow-y-auto").evaluate((body) => body.scrollTo(0, body.scrollHeight));
  await check("sheet_end");
  await sheet.locator("button[type=submit]").click();
  await sheet.waitFor({ state: "detached" });
  if (!page.url().endsWith("/translate/")) throw new Error("making the monster left the page");
  if (!(await focusOnSteps())) throw new Error("focus was lost after the monster was saved");
  if ((await left()) !== before - 1) throw new Error("the count of steps left did not go down");
  await steps.click();
  await sheet.locator("li").first().waitFor();
  if (await sheet.locator("li").last().locator("button").count()) throw new Error("the monster's step is not marked done");
  await check("done");
  await page.keyboard.press("Escape");
  await sheet.waitFor({ state: "detached" });
  await steps.click();
  await sheet.locator("li").nth(2).locator("button").click();
  await sheet.locator("[role=switch]").waitFor();
  await check("reminders");
  // A slow server: the change shows at once, and Done closes without waiting.
  let sent = null;
  await page.route("**/api/settings/notifications", async (route) => {
    sent = route.request().postDataJSON();
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.fulfill({ status: 500, json: {} });
  });
  await sheet.locator("#notif-type").click();
  await page.locator("[role=option]").nth(2).click();
  await sheet.locator("#notif-context").waitFor({ timeout: 1000 });
  await check("reminders_topic");
  await back(sheet.locator(".btn-primary"), "the reminders");
  if (!sent) throw new Error("a change of the reminders was not sent");
  // The refusal is told over the page, not lost with the sheet.
  await page.locator("[role=status] .lucide-circle-alert").waitFor();

  const openStep = async (index) => {
    await steps.click();
    await sheet.locator("li").nth(index).locator("button").click();
  };
  await openStep(3);
  await sheet.locator("li button.state-layer").first().click();
  await sheet.locator("section[aria-live] li").first().waitFor();
  await check("pick");
  await back(null, "the words");

  await openStep(1);
  await sheet.locator("#path-choice").waitFor();
  await check("choice");
  await sheet.locator("[aria-labelledby=path-choice] .choice").first().click();
  await sheet.locator("#path-where").waitFor();
  await check("where");
  await sheet.locator(".choice").first().click();
  await sheet.locator("[role=progressbar]").waitFor();
  await sheet.locator(".choice").first().waitFor();
  const answer = async () => {
    await page.waitForTimeout(400);
    await sheet.locator(".choice").first().click();
  };
  await answer();
  await answer();
  await check("level");
  await back(null, "the level test");
  await openStep(1);
  // Chosen already, so the step goes on from where it was left.
  await sheet.locator("#path-where").waitFor();
  await sheet.locator(".choice").first().click();
  if ((await sheet.locator("[role=progressbar]").getAttribute("aria-valuenow")) !== "8") throw new Error("the level test lost its answers with the sheet");
  for (let n = 0; n < 4; n++) await answer();
  if (HAS_ASCENT) {
    await sheet.locator("#path-level").waitFor();
    await check("level_done");
    await sheet.locator(".page-action .btn-primary").click();
    await sheet.locator("#path-topics").waitFor();
    await chooseOwnTopic(sheet);
    await check("topics");
  } else {
    await sheet.locator("#path-short").waitFor();
    await check("length");
  }
  await sheet.locator(".page-action .btn-primary").click();
  await sheet.locator("#path-today").waitFor();
  if (!(await sheet.locator("#path-today").evaluate((heading) => heading === document.activeElement))) throw new Error("the plan did not take the focus");
  if (await sheet.locator("[aria-haspopup=dialog], #plan-together, #plan-steps").count()) throw new Error("the plan in a sheet can open a sheet over it");
  await check("plan");
  await back(null, "the plan");

  await steps.click();
  await sheet.locator("li").first().waitFor();
  for (const index of [1, 3]) {
    if (await sheet.locator("li").nth(index).locator("button").count()) throw new Error(`step ${index + 1} is not ticked`);
  }
  await check("ticked");
  await sheet.locator("li").first().locator("button").click();
  await sheet.locator("#welcome-native").waitFor();
  await check("setup");
  await sheet.locator(".page-action .btn-primary").click();
  // One question for each language being learned.
  const sweets = sheet.locator(".stage .sweet").first();
  const answers = sheet.locator("button.choice[aria-pressed].w-full");
  for (let asked = 0; asked < 4 && !(await sweets.isVisible()); asked += 1) {
    await answers.first().or(sweets).first().waitFor();
    if (await answers.count()) await answers.first().click();
    await page.waitForTimeout(500);
  }
  await sweets.waitFor();
  await page.waitForTimeout(400);
  await shot("setup_feed", false);
  // A sweet is carried down to the monster: the same finger must not pull the sheet shut.
  const pulled = await sheet.locator(".stage").evaluate(async (stage) => {
    if (typeof Touch !== "function") return false;
    const touch = (type, clientY) => {
      const at = new Touch({ identifier: 1, target: stage, clientX: 150, clientY });
      stage.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === "touchend" ? [] : [at], changedTouches: [at] }));
    };
    touch("touchstart", 300);
    touch("touchmove", 320);
    touch("touchmove", 380);
    await new Promise(requestAnimationFrame);
    const moved = stage.closest(".sheet").style.transform !== "";
    touch("touchend", 380);
    return moved;
  });
  if (pulled) throw new Error("carrying a sweet pulls the sheet shut");
  // The bar of a sheet has the same two ways on as the page.
  for (const step of ["feed", "snake"]) {
    await sheet.locator("button.underline").click();
    if (step === "feed") {
      await sheet.locator(".board").waitFor();
      await check("setup_snake");
    }
  }
  await openShortRun(page, () => check("setup_run"));
  for (const problem of await page.evaluate(runStageChecks)) throw new Error(`steps: the run: ${problem}`);
  await shot("setup_running", false);
  await sheet.locator("button.underline").click();
  await sheet.locator("#welcome-offer").waitFor();
  await check("setup_done");
  await back(sheet.locator(".page-action .btn-secondary"), "the setup");
  // The setup is listed only while it is still ahead.
  await steps.click();
  await sheet.locator("li").first().waitFor();
  if ((await sheet.locator("li").count()) !== 4) throw new Error("the finished setup is still in the list");
  return check.stages;
}

/** The friend's words need the learner's own monster, which the canned learner has not made. */
async function withOwnMonster(context) {
  await context.route(ME, async (route) => {
    const response = await route.fetch();
    const me = await response.json();
    const { friend } = await (await context.request.get(`http://localhost:${PORT}/api/friends/3/words`)).json();
    await route.fulfill({ response, json: { ...me, profile: { nickname: "Bublik", monster: friend.monster } } });
  });
}

const inspect = async (page) => ({ ...(await page.evaluate(pageChecks)), contrast: await page.evaluate(contrastChecks) });

/** Other topics dealt without moving the button, then a topic opened: its words, with "Save all" and "More words" floating over them on a phone. */
async function pickWalk(page, shot) {
  // Under the learner's own topics, which stay where they are.
  const topic = page.locator("section > ul:has(+ button) button.state-layer").first();
  const others = page.locator("section > ul + button");
  const before = { topic: await topic.innerHTML(), box: await others.boundingBox() };
  await others.click();
  if ((await topic.innerHTML()) === before.topic) throw new Error("pick: the same topics were dealt again");
  if (Math.abs((await others.boundingBox()).height - before.box.height) > 1) throw new Error("pick: the button changed size");
  await page.locator("li button.state-layer").first().click();
  await page.locator("section[aria-live] li").first().waitFor();
  await page.waitForTimeout(400);
  await shot("words");
  return { words: await inspect(page) };
}

/** The phrases found in an article: each is a word card. */
async function articleWalk(page, shot) {
  await page.locator("section section li button").first().click();
  await page.locator("section[aria-live] li.card").first().waitFor();
  await page.waitForTimeout(400);
  await shot("phrases");
  return { phrases: await inspect(page) };
}

/** A creator's videos, Back to the list, then an opened video with its phrases, then one still being extracted. */
async function videoWalk(page, shot) {
  const section = (n) => page.locator("[role=group] .filter-chip").nth(n).click();
  await section(1);
  await page.waitForTimeout(400);
  await shot("trending");
  await section(2);
  await page.waitForTimeout(400);
  await shot("creators");
  const creators = await inspect(page);
  // A channel from a learner: the answer is said, and the like shows pressed at once.
  await page.locator("#recommend-channel").fill("@bridges");
  await page.locator("form:has(#recommend-channel) button").click();
  await page.locator("form:has(#recommend-channel) [role=status]:not(:empty)").waitFor();
  await page.locator("li.card button[aria-pressed=false]").first().click();
  await page.locator("li.card button[aria-pressed=true]").first().waitFor();
  await page.waitForTimeout(400);
  const recommended = await inspect(page);
  await shot("recommended");
  await page.locator("li button.state-layer").first().click();
  await page.locator("section[aria-live] li.card").first().waitFor();
  await page.locator("li.card .filter-reset").first().click();
  await page.locator("li.card [role=status]").first().waitFor();
  await page.waitForTimeout(400);
  const found = await inspect(page);
  await shot("found");
  await page.goBack();
  await section(0);
  await page.locator("li.card .btn-primary").first().click();
  await page.locator("section[aria-live] li.card").first().waitFor();
  await page.waitForTimeout(400);
  await shot("phrases");
  const phrases = await inspect(page);
  await page.goBack();
  await page.locator("li.card .btn-primary").nth(1).click();
  await page.locator("[role=progressbar]").waitFor();
  await page.waitForTimeout(400);
  await shot("extracting");
  return { creators, recommended, found, phrases, extracting: await inspect(page) };
}

/** The same answers for a learner whose plan has none of the paid features. */
async function lockPaidFeatures(context) {
  await context.route("**/api/**", async (route) => {
    const response = await route.fetch();
    const body = (await response.text())
      .replace(/"(audio|access|video|clarification|pronunciation|voiceInput|photoTranslate|mentor|etymology)":"ok"/g, '"$1":"locked"')
      .replace(/"(clarification|mentor|etymology)":true/g, '"$1":false')
      .replace(/("current":\{"name":"plus"[^}]*?"features":)\[[^\]]*\]/, "$1[]");
    await route.fulfill({ response, body });
  });
}

/** What a locked button opens: the plans over a dictionary row, then over the word's own sheet. */
async function lockedWalk(page, shot) {
  const states = {};
  const check = async (state) => {
    await page.waitForTimeout(500);
    states[state] = { ...(await page.evaluate(pageChecks)), contrast: await page.evaluate(contrastChecks) };
    await shot(state, false);
  };
  const plans = page.locator("[role=dialog]:has(table)");
  await page.locator(".btn-icon:has(.lucide-volume-2)").first().click();
  await plans.locator("tr[aria-current=true]:has(th .lucide-volume-2)").waitFor();
  await check("sound");
  await plans.locator("tbody button").nth(1).click();
  await page.locator(".menu:not([role=menu])").waitFor();
  await check("about");
  // Escape closes the explanation first and leaves the plans.
  await page.keyboard.press("Escape");
  await page.locator(".menu").waitFor({ state: "detached" });
  await plans.waitFor();
  await page.keyboard.press("Escape");
  await plans.waitFor({ state: "detached" });
  await page.locator(".btn-card:has(.lucide-book-open)").first().click();
  const more = page.locator("[role=dialog] .btn-icon:has(.lucide-sparkles)").first();
  await more.click();
  const mentor = page.locator("[role=menuitem]:has(.lucide-gem)").first();
  await mentor.waitFor();
  await check("word");
  await mentor.click();
  await plans.locator("tr[aria-current=true]").waitFor();
  await check("word_plans");
  await page.keyboard.press("Escape");
  await plans.waitFor({ state: "detached" });
  // Only the plans close: the word stays open under them.
  await more.waitFor();
  return states;
}

/** A photographed notice; its texts stand where the canned answer of `POST /photo/translate` says. */
function photoPage() {
  const line = (text, x, y, size, rest = "") =>
    `<div style="position:absolute;left:${x * 1000}px;top:${y * 1300}px;font:${size}px/1.15 serif;${rest}">${text}</div>`;
  return `<body style="margin:0;height:1300px;background:linear-gradient(120deg,#e4d5b8,#f6ecd8);color:#3a2412">${[
    line("Anadolu Sofrası", 0.22, 0.06, 78, "color:#a01818"),
    line("Mercimek çorbası", 0.1, 0.2, 42),
    line("120 TL", 0.7, 0.2, 42),
    line("Izgara levrek, roka salatası ile", 0.1, 0.28, 42),
    line("Yanınızda çocuk varsa lütfen elini bırakmayınız.", 0.1, 0.38, 42, "width:800px"),
    line("Çıkış", 0.36, 0.56, 80, "width:280px;text-align:center;background:#0a6a3c;color:#fff"),
    line("the committee published several specific recommendations that cover common situations and every claim must be supported by receipts ".repeat(3), 0.1, 0.74, 24, "width:800px"),
  ].join("")}`;
}

/** Small print under a finger: a double tap keeps to one word beside the handles, and two fingers zoom the photo alone. */
async function smallPrint(page, dialog, taken) {
  const stage = dialog.locator("img[alt]:not([alt='']):visible").first();
  // Not Playwright's own `touchscreen`: it has one finger. WebKit has no way to send two.
  const cdp = await page.context().newCDPSession(page).catch(() => null);
  if (!cdp) return;
  const touch = (type, ...touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
  const tap = async (x, y) => {
    await touch("touchStart", { x, y });
    await touch("touchEnd");
    await page.waitForTimeout(80);
  };
  await stage.evaluate((img) => img.parentElement.parentElement.scrollTo(0, 1e6));
  const seen = await stage.evaluate((img) => {
    const { left, top, bottom, width } = img.parentElement.parentElement.getBoundingClientRect();
    return { left, top, bottom, width };
  });
  for (const [x, y] of [[0.2, 0.755], [0.45, 0.775], [0.7, 0.795], [0.3, 0.815]]) {
    const photo = await stage.boundingBox();
    const at = [photo.x + photo.width * x, photo.y + photo.height * y];
    await tap(...at);
    const first = await taken.innerText();
    await tap(...at);
    const second = await taken.innerText();
    if (first !== second) throw new Error(`a double tap took "${first}", then "${second}"`);
    await page.waitForTimeout(450);
  }
  const before = await stage.boundingBox();
  const [x, y] = [seen.left + seen.width / 2, seen.top + 80];
  const fingers = (apart) => [{ x: x - apart, y, id: 0 }, { x: x + apart, y, id: 1 }];
  await touch("touchStart", ...fingers(30));
  for (let apart = 35; apart <= 90; apart += 5) await touch("touchMove", ...fingers(apart));
  await touch("touchEnd");
  await page.waitForTimeout(100);
  const after = await stage.boundingBox();
  const grown = after.width / before.width;
  if (grown < 2.5 || grown > 3.5) throw new Error(`two fingers zoomed the photo ${grown.toFixed(2)} times, not 3`);
  const place = (box) => (y - box.y) / box.height;
  if (Math.abs(place(before) - place(after)) > 0.02) throw new Error("the place between the fingers moved away");
  if (!(await dialog.isVisible())) throw new Error("two fingers closed the sheet");
  await dialog.locator("button:has(.lucide-zoom-out)").click();
}

async function photoWalk(page, shot) {
  const check = stageChecker(page, (name) => shot(name, false));
  const studio = await page.context().newPage();
  await studio.setViewportSize({ width: 1000, height: 1300 });
  await studio.setContent(photoPage());
  const buffer = await studio.screenshot({ type: "jpeg" });
  await studio.close();
  const dialog = page.locator("[role=dialog]");
  const tab = (icon) => dialog.locator(`button[aria-pressed]:has(.${icon})`);
  await page.setInputFiles("input[type=file][accept='image/*']", { name: "photo.jpg", mimeType: "image/jpeg", buffer });
  await dialog.locator("li").first().waitFor();
  await check("asked");
  await dialog.locator("[role=status] .btn-primary").click();
  await check("translated");
  await dialog.locator("button[aria-expanded]").click();
  await dialog.locator("input[type=search]").waitFor();
  await check("languages");
  await dialog.locator("input[type=search]").fill("jap");
  await check("languages_found");
  await dialog.locator("li button").first().click();
  await dialog.locator("button[aria-expanded=false]:focus").waitFor();
  await tab("lucide-whole-word").click();
  await dialog.locator("li .filter-chip").first().waitFor();
  await check("words");
  // A word nobody offered, taken by a double tap on the photo itself, then made a phrase.
  const image = dialog.locator("img[alt]:not([alt='']):visible").first();
  const { width, height } = await image.boundingBox();
  const taken = dialog.locator("p[tabindex='-1']");
  const at = { x: width * 0.17, y: height * 0.215 };
  // Until the device has found the words, a tap on the photo has nothing to take.
  await dialog.locator("[data-words-found=true]").waitFor({ timeout: 20_000 });
  await image.dblclick({ position: at, force: true });
  await taken.waitFor({ timeout: 2000 });
  await dialog.locator(".border-dashed").last().click();
  if ((await taken.innerText()).trim().split(" ").length !== 2) throw new Error("the neighbour did not join the word");
  // The price stands on the same line, far to the right: another column, no part of the phrase.
  if (await dialog.locator(".border-dashed").count()) throw new Error("a word of another column is offered to the phrase");
  await check("words_phrase");
  if (await page.evaluate(() => matchMedia("(pointer: coarse)").matches)) await smallPrint(page, dialog, taken);
  // The server never answers here: the word must still show as saved, with nothing left to wait for.
  await page.route("**/api/photo/save", () => {});
  await dialog.locator("li .filter-chip").first().click();
  await dialog.locator(".btn-primary").last().click();
  await dialog.locator("li .filter-chip[aria-pressed=true]:disabled").first().waitFor({ timeout: 1000 });
  await dialog.locator("li .filter-chip:enabled").first().waitFor({ timeout: 1000 });
  await check("words_saved");
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });

  await lockPaidFeatures(page.context());
  await page.reload();
  await settle(page);
  await page.setInputFiles("input[type=file][accept='image/*']", { name: "photo.jpg", mimeType: "image/jpeg", buffer });
  await dialog.locator("li .filter-chip").first().waitFor();
  await check("locked");
  await tab("lucide-languages").click();
  await page.locator("[role=dialog] tr[aria-current=true]:has(th .lucide-camera)").waitFor();
  await check("plans");
  await page.keyboard.press("Escape");
  await dialog.locator("li .filter-chip").first().waitFor();
  return check.stages;
}

/** The address is cleaned once it has opened the plans, so the reload every page gets here shows them closed. */
async function planLinkWalk(page, shot) {
  await page.goto(`http://localhost:${PORT}${PAGES.planlink}`);
  await page.locator("[role=dialog] tr[aria-current=true]:has(th .lucide-puzzle)").waitFor();
  await page.waitForTimeout(500);
  const plans = { ...(await page.evaluate(pageChecks)), contrast: await page.evaluate(contrastChecks) };
  await shot("plans", false);
  return { plans };
}

/** Turning the renewal off: the question, Escape back to the button, then the page that says it is off. */
async function renewalOffWalk(page, shot) {
  const check = stageChecker(page, shot);
  const leave = page.locator("section > div:last-of-type > button");
  const sheet = page.locator("[role=dialog]:has(#renewal-off-form)");
  await leave.click();
  await sheet.waitFor();
  // Not `check`: its full-page shot replays the sheet's opening and catches it half-way.
  await page.waitForTimeout(500);
  check.stages.leaving = { ...(await page.evaluate(pageChecks)), contrast: await page.evaluate(contrastChecks) };
  await shot("leaving", false);
  await page.keyboard.press("Escape");
  await sheet.waitFor({ state: "detached" });
  if (!(await leave.evaluate((button) => button === document.activeElement))) throw new Error("focus did not return to the button");
  await leave.click();
  await sheet.locator(".choice").first().click();
  await sheet.locator("textarea").fill("Hund");
  const report = page.waitForRequest((request) => request.url().endsWith("/api/report"));
  await sheet.locator("button[type=submit]").click();
  await report;
  await sheet.waitFor({ state: "detached" });
  if (await leave.count()) throw new Error("the button is still there after the renewal was turned off");
  if (!(await page.evaluate(() => document.activeElement?.matches("header p")))) throw new Error("focus was lost after the renewal was turned off");
  await check("left");
  return check.stages;
}

/** Headless browsers have no share sheet, phones do: with it the links get one more button. */
function withShareSheet() {
  Navigator.prototype.share = () => Promise.resolve();
}

/** Headless browsers may lack the codec or the speaker, and real speech takes minutes: each clip ends at once. */
function instantSpeech() {
  // A lesson is slow on purpose; its silences (PACE in use-kids-game.ts) are cut short here, but not the count of the
  // way out, which `kidsWayOut` watches.
  const later = window.setTimeout;
  window.setTimeout = (run, ms = 0, ...rest) => later(run, !window.unhurried && ms >= 400 && ms <= 2000 ? ms / 10 : ms, ...rest);
  HTMLMediaElement.prototype.play = function () {
    setTimeout(() => this.onended?.(new Event("ended")), 20);
    return Promise.resolve();
  };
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

/** "Explain it to the monster": a miss, a guessed word, then the list at the end. */
async function explainWalk(page, shot) {
  const stages = {};
  const check = async (name) => {
    await page.waitForTimeout(400);
    stages[name] = { ...(await page.evaluate(pageChecks)), contrast: await page.evaluate(contrastChecks) };
    await shot(name);
  };
  const tell = async (text) => {
    await page.fill("#explain-input", text);
    await page.press("#explain-input", "Enter");
  };
  await tell("Man wohnen dort.");
  await page.locator("#explain-input").waitFor({ state: "detached" });
  await check("missed");
  await page.locator(".card .btn-primary").click();
  await tell("Man wohnt dort. Es hat ein Dach.");
  await page.locator("#explain-input").waitFor({ state: "detached" });
  await page.locator("[role=status] li button").first().click();
  await check("guessed");
  await page.locator(".card .btn-primary").click();
  await missedWordsWalk(page, check, "feed");
  return stages;
}

/** The reminders, closed by Done; then the level to reach: the sheet from Settings, then its list of levels. */
async function levelsWalk(page, shot) {
  const check = stageChecker(page, shot);
  const row = page.locator("button:has(.lucide-bell)");
  await row.click();
  const sheet = page.locator("[role=dialog]");
  await sheet.locator("[role=switch]").waitFor();
  await sheet.locator(".btn-primary").click();
  await sheet.waitFor({ state: "detached" });
  if (!(await row.evaluate((button) => button === document.activeElement))) throw new Error("focus did not return to the row of the reminders");
  await page.locator("button:has(.lucide-target)").click();
  await page.locator("#goal-level-de").waitFor();
  await check("levels");
  await page.locator("#goal-level-de").click();
  await page.locator("[role=option]").first().waitFor();
  await check("levels_open");
  return check.stages;
}

/** The step of the short run, from its button to the first phrase. */
async function openShortRun(page, look) {
  const start = page.locator(".welcome .page-action .btn-primary");
  await page.waitForFunction(() => document.activeElement?.matches(".welcome h2[data-heading]") && document.querySelector(".welcome .page-action .btn-primary"));
  await page.waitForTimeout(400);
  await look();
  await start.click();
  // Software rendering is slow, hence the long waits.
  await page.locator(".stage .hud").waitFor({ timeout: 60_000 });
  if ((await page.locator(".stage [role=switch]").getAttribute("aria-checked")) !== "false") throw new Error("the short run makes sounds nobody asked for");
}

/** Plays the short run to its end: up and down in turn do for every lesson and at every gate. */
async function finishShortRun(page) {
  const stage = page.locator(".stage");
  for (let turn = 0; turn < 600 && (await stage.count()); turn++) {
    await page.keyboard.press(turn % 2 ? "ArrowDown" : "ArrowUp");
    await page.waitForTimeout(250);
  }
  if (await stage.count()) throw new Error("welcome: the short run does not end");
}

/** The whole first visit: languages, level, a miss and a hint in the first two games, a short run, the words kept, the offer, and the same offer among the plans. */
async function welcomeWalk(page, shot) {
  const check = stageChecker(page, shot);
  const onHeading = async (state) => {
    await page.waitForFunction(() => document.activeElement?.matches("[data-heading]"), null, { timeout: 3000 }).catch(() => {
      throw new Error(`welcome: no focus on the heading of "${state}"`);
    });
  };
  // The sweets are painted by a gradient, which the check of contrast cannot read.
  const look = async (state) => {
    await check(state);
    check.stages[state].contrast = [];
  };
  if ((await page.locator("[data-heading]").count()) !== 1) throw new Error("welcome: the first step has no heading");
  const next = page.locator(".page-action .btn-primary");
  const picked = page.locator(".choice[aria-pressed=true]");
  for (let left = await picked.count(); left > 0; left--) await picked.first().click();
  if (!(await next.isDisabled())) throw new Error("welcome: goes on with no language picked");
  await page.locator(".choice", { hasText: "Deutsch" }).or(page.locator(".choice").nth(1)).first().click();
  await page.locator(".choice", { hasText: "English" }).click();
  await next.click();
  await onHeading("level");
  await check("level");
  await page.locator(".choice").first().click();
  await page.waitForTimeout(600);
  await page.locator(".choice").first().click();
  await page.locator(".stage .sweet").first().waitFor();
  await onHeading("feed");
  if ((await page.locator(".welcome [role=switch]").getAttribute("aria-checked")) !== "false") throw new Error("welcome: the games make sounds nobody asked for");
  await page.waitForTimeout(500);
  await look("feed");
  // All of the game fits: a finger on the stage never scrolls the page.
  const hidden = await page.evaluate(() => {
    const card = document.querySelector(".stage").closest(".card").getBoundingClientRect();
    return Math.round(card.bottom - innerHeight);
  });
  if (hidden > 0 && !(await page.evaluate(() => innerHeight <= 480))) throw new Error(`welcome: ${hidden}px of the first game are under the edge of the screen`);
  // The right one is the first option of the first word, the second of the second (fixtures.mjs).
  await page.keyboard.press("Digit2");
  await page.locator(".answer .btn-primary").waitFor();
  await page.waitForTimeout(400);
  await look("feed_missed");
  await page.locator(".answer .btn-primary").click();
  // The missed one comes back last.
  for (const digit of [2, 3, 1]) {
    await page.waitForTimeout(400);
    await page.keyboard.press(`Digit${digit}`);
    await page.waitForTimeout(1000);
  }
  await page.locator(".board").waitFor();
  await onHeading("snake");
  await check("snake");
  const hinted = page.locator(".board .ring-4");
  for (let word = 0; word < 2; word++) {
    for (let letter = 0; letter < 4; letter++) {
      await page.locator(".hint button").click();
      await hinted.click();
    }
    if (word === 0) await check("snake_solved");
    await page.waitForTimeout(1300);
  }
  await openShortRun(page, () => check("run"));
  await look("running");
  for (const problem of await page.evaluate(runStageChecks)) throw new Error(`welcome: the run: ${problem}`);
  // To its end on a phone and a computer; the rest skip it.
  if (["390x844", "1440x900"].includes(`${page.viewportSize().width}x${page.viewportSize().height}`)) await finishShortRun(page);
  else await page.locator("button.underline").click();
  await page.locator("#welcome-offer").waitFor();
  await onHeading("end");
  await check("end");
  if ((await page.locator("section ul.divide-y").first().locator("> li").count()) !== 3) throw new Error("welcome: not every word met is listed at the end");
  // Both ways on are in sight and of one size of target.
  const ways = await page.locator(".page-action > *").evaluateAll((all) => all.map((way) => way.getBoundingClientRect().height));
  if (ways.length !== 2 || ways.some((height) => height < 44)) throw new Error("welcome: going on without paying is not a button beside the other");
  await page.locator("section ul.divide-y").first().locator("button").first().click();
  await page.locator(".menu .btn-icon-danger").click();
  await check("word_open");
  await page.keyboard.press("Escape");
  await page.locator("section ul.divide-y").first().locator(".btn-card").waitFor();
  await check("word_removed");
  await offerOnPlans(page, check);
  return check.stages;
}

/** The first day's price among the plans, during the trial week: the plan the learner is trying can be bought. */
async function offerOnPlans(page, check) {
  const { offer } = await page.evaluate(() => fetch("/api/onboarding/complete", { method: "POST" }).then((answer) => answer.json()));
  await page.route("**/api/plan", async (route) => {
    const info = await (await route.fetch()).json();
    const plans = info.plans.map((plan) => ({ ...plan, current: plan.name === "pro", buyable: plan.name === "pro" }));
    await route.fulfill({ json: { ...info, plans, offer, current: { ...info.current, name: "pro", label: offer.label, trial: true, renews: null } } });
  });
  let paid = null;
  await page.route("**/api/plan/checkout", (route) => {
    paid = route.request().postDataJSON();
    return route.fulfill({ status: 409, json: { code: "offer_ended" } });
  });
  await page.goto(`http://localhost:${PORT}${PAGES.plan}`);
  await page.locator("article s").waitFor();
  await check("plans");
  await page.locator("article:has(s) .btn-primary").click();
  await page.locator("section [role=status]").first().waitFor();
  if (paid?.plan !== "pro" || paid.offer !== true) throw new Error("plans: the price that was shown is not the one asked for");
  // The page asks for the plans once more: that answer may come after it is closed.
  await page.unrouteAll({ behavior: "ignoreErrors" });
}

/** Collects the checks of each state a walk stops at. */
function stageChecker(page, shot) {
  const check = async (name) => {
    await page.waitForTimeout(400);
    check.stages[name] = { ...(await page.evaluate(pageChecks)), contrast: await page.evaluate(contrastChecks) };
    await shot(name);
  };
  check.stages = {};
  return check;
}

/** Taps every fold of the card, so what hides under "Details" is checked too; a second call shuts them again. */
async function openFolds(page) {
  for (const fold of await page.locator("article.card details > summary").all()) await fold.click();
  await page.waitForTimeout(400);
}

async function audit() {
  if (!fs.existsSync(DIST)) throw new Error(`No build at ${DIST}: run the web build first.`);
  const require = createRequire(import.meta.url);
  const { [process.env.BROWSER ?? "chromium"]: engine } = require("playwright");
  fs.mkdirSync(OUT, { recursive: true });
  // One port per fixture set would need more origins; instead each set gets its own server after the one before.
  let server;
  const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: "localhost,127.0.0.1" } : undefined;
  const browser = await engine.launch({ proxy });

  const pages = Object.entries(PAGES).filter(([name]) => !process.env.PAGES || list("PAGES", "").includes(name));
  const views = process.env.VIEWS === "all" ? ALL_VIEWS : list("VIEWS", "390x844,820x1180,1180x820,1440x900");
  const report = [];
  const failures = [];
  for (const length of list("LENS", "short,long,phrasal")) {
    if (server) await new Promise((resolve) => server.close(resolve));
    server = await startServer(length);
    const jobs = [];
    for (const [name, url] of pages)
      for (const view of views)
        for (const theme of list("THEMES", "light,dark")) jobs.push({ name, url, view, theme, length });

    const run = async ({ name, url, view, theme }) => {
      const [width, height] = view.split("x").map(Number);
      const phone = width < 768;
      const tag = `${name}_${view}_${theme}_${length}`;
      const context = await browser.newContext({ viewport: { width, height }, isMobile: phone, hasTouch: phone, colorScheme: theme, serviceWorkers: "block", ...(name === "welcome" || name === "steps" ? { locale: NEWCOMER } : {}) });
      await context.addInitScript(watchShifts);
      await context.addInitScript(watchJumps);
      await context.addInitScript(watchClashes);
      // Pictures from YouTube, drawn here so a run needs no network.
      const picture = '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360"><rect width="480" height="360" fill="#7a8"/><circle cx="240" cy="180" r="90" fill="#fc6"/></svg>';
      await context.route(/ytimg\.com|ggpht\.com/, (route) => route.fulfill({ contentType: "image/svg+xml", body: picture }));
      if (name === "kids") await context.addInitScript(instantSpeech);
      if (name === "share") await context.addInitScript(withShareSheet);
      if (name === "locked") await lockPaidFeatures(context);
      if (name === "steps") await asNewcomer(context);
      if (name === "words") await withOwnMonster(context);
      const page = await context.newPage();
      if (process.env.NOW) await page.clock.setFixedTime(new Date(process.env.NOW));
      // Everything is served from this machine: what takes longer is not coming.
      page.setDefaultTimeout(15000);
      page.on("pageerror", (error) => process.stdout.write(`PAGE ERROR ${tag}: ${error.message}\n`));
      const shot = (suffix, fullPage = true) => page.screenshot({ path: path.join(OUT, `${tag}${suffix ? `_${suffix}` : ""}.png`), fullPage });
      try {
        await page.goto(`http://localhost:${PORT}${url}`);
        await settle(page);
        const first = await page.evaluate(pageChecks);
        await page.reload();
        await settle(page);
        const entry = { tag, name, view, theme, length, firstCls: first.cls, ...(await page.evaluate(pageChecks)) };
        entry.bars.push(...(await clashesWhileScrolling(page)));
        entry.contrast = await page.evaluate(contrastChecks);
        await shot("");
        if (name === "translate") {
          await page.fill("#translate-input", "Hund");
          await page.press("#translate-input", "Enter");
          // The finished card: every stage of the stream has landed and the card stopped saying it is busy.
          await page.waitForSelector("article.card[aria-busy=false]", { timeout: 15000 });
          await page.waitForTimeout(600);
          entry.card = await page.evaluate(pageChecks);
          entry.contrast.push(...(await page.evaluate(contrastChecks)));
          await shot("card");
          await openFolds(page);
          entry.open = await page.evaluate(pageChecks);
          entry.contrast.push(...(await page.evaluate(contrastChecks)));
          await shot("open");
          await openFolds(page);
          entry.modeBoxTops = await modeDrift(page, shot);
        }
        if (name === "explain") {
          entry.walk = await explainWalk(page, shot);
          entry.contrast.push(...Object.values(entry.walk).flatMap((stage) => stage.contrast));
        }
        if (name === "kids") entry.stage = await kidsWalk(page, shot);
        if (name === "feed") {
          entry.feed = await feedWalk(page, shot);
          entry.walk = await feedEndWalk(page, shot);
          entry.contrast.push(...entry.walk.done.contrast);
        }
        if (name === "run") {
          entry.run = await runWalk(page, shot);
          entry.contrast.push(...entry.run.contrast);
        }
        if (name === "slope") {
          entry.slope = await slopeWalk(page, shot, { theme, view });
          entry.contrast.push(...entry.slope.contrast);
        }
        const walks = {
          photo: photoWalk,
          lock: lockWalk,
          snake: snakeWalk,
          radio: radioWalk,
          share: shareWalk,
          icons: iconsWalk,
          words: reactionWalk,
          locked: lockedWalk,
          plan: renewalOffWalk,
          planlink: planLinkWalk,
          videos: videoWalk,
          articles: articleWalk,
          pick: pickWalk,
          path: pathWalk,
          pathScene: pathSceneWalk,
          pathHistory: pathHistoryWalk,
          pathStage: pathStageWalk,
          pathDay: pathDayWalk,
          pathLangs: pathLangsWalk,
          pathShort: pathShortWalk,
          rules: rulesWalk,
          rulesLesson: lessonWalk,
          memes: memesWalk,
          steps: stepsWalk,
          banners: bannersWalk,
          settings: levelsWalk,
          welcome: welcomeWalk,
        };
        const walk = walks[name];
        if (walk) {
          entry.walk = await walk(page, shot);
          entry.contrast.push(...Object.values(entry.walk).flatMap((state) => state.contrast));
        }
        if (name === "review") {
          // A double tap on "Show answer" lands on the grades that take its place: it must not grade the word.
          let graded = 0;
          page.on("request", (request) => (graded += request.method() === "POST" && request.url().includes("/review") ? 1 : 0));
          await page.locator("article.card .btn-primary").dblclick();
          await page.locator(".rating-grades").waitFor();
          if (graded > 0) throw new Error("a double tap on Show answer graded the word");
          // However long the front, the answer (its word and synonyms) ends up above the floating grades (or, on a wide screen, the grades in view).
          await page.waitForFunction(() => {
            const anchor = document.querySelector(".rating-anchor").getBoundingClientRect();
            const bar = document.querySelector(".rating-bar");
            const floats = getComputedStyle(bar).position === "fixed";
            return anchor.top > 0 && anchor.bottom <= (floats ? bar.getBoundingClientRect().top : innerHeight);
          }, undefined, { timeout: 3000 });
          // The answer is the translation and its synonyms; everything else waits folded in its row.
          const spilled = await page.locator("article.card details[open]").count();
          if (spilled > 0 || !(await page.locator("article.card .rating-anchor").locator("xpath=..").locator(".word-chip").first().isVisible())) throw new Error("the answer is not just the translation and its synonyms");
          await shot("answer");
          await openFolds(page);
          entry.open = await page.evaluate(pageChecks);
          entry.contrast.push(...(await page.evaluate(contrastChecks)));
          await shot("open");
          // The other way round: the next card's "Show answer" takes the grades' place, and the second tap must not open it.
          await page.route(/\/api\/review\/\d+(\?|$)/, async (route) => {
            const next = await page.evaluate(() => fetch("/api/review/next").then((response) => response.json()));
            await route.fulfill({ json: { ...next, stageUp: null } });
          });
          await page.evaluate(() => {
            const show = "article.card .page-action > .btn-primary";
            new MutationObserver((_, observer) => {
              const button = document.querySelector(show);
              if (!button) return;
              observer.disconnect();
              button.click();
              document.body.dataset.secondTap = "1";
            }).observe(document.body, { childList: true, subtree: true });
          });
          await page.locator(".rating-grades button").nth(2).click();
          await page.locator("body[data-second-tap]").waitFor();
          await page.waitForTimeout(450);
          if (await page.locator(".rating-grades").count()) throw new Error("a double tap on a grade opened the next answer");
          await page.locator("article.card .page-action > .btn-primary").click();
          await page.locator(".rating-grades").waitFor();
        }
        report.push(entry);
      } catch (error) {
        const reason = `FAILED ${tag}: ${String(error.message).split("\n").slice(0, 3).join(" ")}`;
        process.stdout.write(`${reason}\n`);
        failures.push(reason);
        await shot("FAILED", false).catch(() => undefined);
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
  server?.close();
  fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 1));
  summarize(report, failures);
}

function summarize(report, failures) {
  // A page the checks could not finish is unchecked, not clean.
  const problems = [...failures];
  for (const entry of report) {
    const checks = [entry, entry.card, entry.open, entry.run?.menu, entry.run?.shop, entry.run?.checks, entry.slope?.checks, ...Object.values(entry.walk ?? {})].filter(Boolean);
    for (const check of checks) {
      for (const label of check.spilled) problems.push(`${entry.tag}: the button "${label}" leaves its row`);
      for (const text of check.cut) problems.push(`${entry.tag}: cut off with "…": ${text}`);
      if (check.overflowX) problems.push(`${entry.tag}: horizontal scroll by ${check.overflowX}px`);
      for (const problem of new Set(check.bars ?? [])) problems.push(`${entry.tag}: the floating bar, ${problem}`);
      const offScale = check.sizes.filter((size) => !TYPE_SCALE.has(size) && !GAME_TYPE_SCALE.has(size));
      if (offScale.length) problems.push(`${entry.tag}: font sizes off the scale ${offScale.join(" ")}`);
      const otherFonts = check.fonts.filter((font) => !FONT_FAMILIES.has(font));
      if (otherFonts.length) problems.push(`${entry.tag}: other fonts ${otherFonts.join(", ")}`);
    }
    // As the page opens; what a learner then opens or answers may bring a button of its own.
    if (entry.actions.length > 1) problems.push(`${entry.tag}: more than one main action on the first screen: ${entry.actions.join(" | ")}`);
    // Google's "good" CLS is 0.1; a warm repeat visit should be far below it.
    if (entry.card?.jumps.length) problems.push(`${entry.tag}: text on the translate card jumps while it streams in ${JSON.stringify(entry.card.jumps)}`);
    if (entry.cls > 0.02) problems.push(`${entry.tag}: layout shift on a repeat visit ${entry.cls} ${JSON.stringify(entry.shifts)}`);
    if (entry.firstCls > 0.1) problems.push(`${entry.tag}: layout shift on a first visit ${entry.firstCls}`);
    for (const failure of new Set(entry.contrast)) problems.push(`${entry.tag}: contrast below WCAG AA, ${failure}`);
    for (const problem of entry.stage ?? []) problems.push(`${entry.tag}: kids mode, ${problem}`);
    for (const problem of entry.feed ?? []) problems.push(`${entry.tag}: feed the monster, ${problem}`);
    for (const problem of entry.run?.problems ?? []) problems.push(`${entry.tag}: run by the phrase, ${problem}`);
    for (const problem of entry.slope?.problems ?? []) problems.push(`${entry.tag}: the slope, ${problem}`);
    if (entry.modeBoxTops) {
      const [, mentor, grammar] = entry.modeBoxTops;
      if (mentor !== grammar) problems.push(`${entry.tag}: the text box moves between modes ${entry.modeBoxTops.join(" → ")}`);
    }
  }
  process.stdout.write(`${report.length} shots in ${OUT}\n`);
  if (problems.length) process.exitCode = 1;
  process.stdout.write(problems.length ? `${problems.join("\n")}\n` : "No problems found by the checks; now look at the shots.\n");
}

if (process.argv.includes("--serve")) {
  const length = process.env.LENS ?? "short";
  await startServer(length);
  process.stdout.write(`Serving dist with ${length} fixtures on http://localhost:${PORT}/translate/\n`);
} else {
  await audit();
}
