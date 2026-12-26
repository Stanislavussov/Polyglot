/**
 * Spec — the "back" link above a page's title leads to where the learner came from.
 *
 * 1. Opened from another page of the site, in place or as a new document: back to that very page and address.
 * 2. Opened directly (an address, a link from outside, a new tab): nothing to return to, so the link keeps its own section.
 * 3. Steps inside one page (a rule after a rule) do not count: back leaves the page in one press.
 * 4. After going back, that page still remembers where it was opened from: two pages never lead to each other in a circle.
 * 5. Signing in and the first steps are not a place to return to.
 * 6. A page that took the place of another in the history has no page behind it that could be named.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { arrive, cameFrom, goBack, openAddress, replacePage } from "./came-from";

const SITE = "https://polyglot.test";

/** One tab: its history, and what a new document in it knows. */
class Tab {
  entries: { url: string; state: unknown }[] = [];
  at = -1;
  referrer = "";

  history = {
    pushState: (state: unknown, _: string, href: string) => this.put(href, state),
    replaceState: (state: unknown) => {
      this.entry.state = state;
    },
    go: (steps: number) => {
      this.at += steps;
    },
  };

  constructor() {
    Object.defineProperties(this.history, {
      state: { get: () => this.entry.state },
      length: { get: () => this.entries.length },
    });
  }

  get entry(): { url: string; state: unknown } {
    const entry = this.entries[this.at];
    if (!entry) throw new Error("the tab was left");
    return entry;
  }

  get address(): string {
    const { pathname, search } = new URL(this.entry.url);
    return pathname + search;
  }

  put(href: string, state: unknown = null): void {
    this.entries = [...this.entries.slice(0, this.at + 1), { url: new URL(href, SITE).href, state }];
    this.at++;
  }

  /** An ordinary link: a new document, told what led to it. */
  follow(href: string): void {
    this.referrer = this.entry.url;
    this.put(href);
    arrive();
  }

  /** Typed in, or opened from another site. */
  openDirectly(href: string, referrer = ""): void {
    this.referrer = referrer;
    this.put(href);
    arrive();
  }
}

let tab: Tab;

beforeEach(() => {
  tab = new Tab();
  const stored = new Map<string, string>();
  const location = {
    origin: SITE,
    get href() {
      return tab.entry.url;
    },
    get pathname() {
      return new URL(tab.entry.url).pathname;
    },
    get search() {
      return new URL(tab.entry.url).search;
    },
    replace(href: string) {
      tab.referrer = tab.entry.url;
      tab.entries[tab.at] = { url: new URL(href, SITE).href, state: null };
      arrive();
    },
  };
  vi.stubGlobal("window", { location, history: tab.history });
  vi.stubGlobal("document", {
    get referrer() {
      return tab.referrer;
    },
  });
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  });
});

afterEach(() => vi.unstubAllGlobals());

describe("a page opened from another page", () => {
  it("leads back to it, with its search and page, after an ordinary link", () => {
    tab.openDirectly("/dictionary/?q=haus&page=2");
    tab.follow("/dictionary/ask/?id=7");
    expect(cameFrom()?.href).toBe("/dictionary/?q=haus&page=2");
    goBack();
    expect(tab.address).toBe("/dictionary/?q=haus&page=2");
  });

  it("leads back to it after a menu button, which switches pages in place", () => {
    tab.openDirectly("/translate/");
    openAddress("/learn/mentor/");
    expect(cameFrom()?.href).toBe("/translate/");
    goBack();
    expect(tab.address).toBe("/translate/");
  });

  it("still knows it after a reload", () => {
    tab.openDirectly("/review/");
    openAddress("/learn/rules/");
    tab.referrer = "";
    arrive();
    expect(cameFrom()?.href).toBe("/review/");
  });

  it("never leads in a circle: the page returned to remembers its own way back", () => {
    tab.openDirectly("/learn/");
    tab.follow("/learn/mistakes/");
    tab.follow("/learn/rules/?topic=x");
    goBack();
    expect(cameFrom()?.href).toBe("/learn/");
  });
});

describe("a page opened directly", () => {
  it.each(["", "https://t.me/"])("has nowhere to return to (from %o)", (referrer) => {
    tab.openDirectly("https://elsewhere.test/");
    tab.openDirectly("/learn/rules/", referrer);
    expect(cameFrom()).toBeNull();
  });

  it("has nowhere to return to in a new tab, whose history is empty", () => {
    tab.openDirectly("/learn/rules/", `${SITE}/learn/`);
    expect(cameFrom()).toBeNull();
  });

  it.each(["/login/?next=%2Flearn%2Frules%2F", "/welcome/", "/no-such-page/"])("does not return to %s", (before) => {
    tab.openDirectly(before);
    tab.follow("/learn/rules/");
    expect(cameFrom()).toBeNull();
  });
});

describe("steps inside one page", () => {
  it("are all left at once", () => {
    tab.openDirectly("/translate/");
    tab.follow("/learn/rules/");
    openAddress("/learn/rules/?lesson=a");
    openAddress("/learn/rules/");
    expect(cameFrom()).toEqual({ href: "/translate/", steps: 3 });
    goBack();
    expect(tab.address).toBe("/translate/");
  });

  it("do not make up a way back for a page opened directly", () => {
    tab.openDirectly("/learn/rules/");
    openAddress("/learn/rules/?topic=x");
    expect(cameFrom()).toBeNull();
  });
});

describe("a page put in the place of another", () => {
  it("does not name the page it replaced, which Back no longer reaches", () => {
    tab.openDirectly("/friends/words/?with=3");
    tab.follow("/dictionary/?sendTo=3");
    replacePage("/friends/words/?with=3");
    expect(cameFrom()).toBeNull();
    tab.follow("/friends/profile/?with=3");
    expect(cameFrom()?.href).toBe("/friends/words/?with=3");
  });
});
