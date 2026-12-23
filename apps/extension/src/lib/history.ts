/**
 * What the learner looked up and where, so that they can find the word and its page again. It stays
 * in this browser: the addresses of the pages someone reads reach our server only after the learner
 * switches on keeping them in the account.
 */
import type { Failure, Result, Selected } from "./messages.js";

export interface Visit extends Selected {
  /** When, in ms; also what tells one entry from another. */
  at: number;
  /** Missing when the lookup did not work out: the word and its page are worth keeping all the same. */
  translation?: string;
  url?: string;
  title?: string;
}

export interface HistoryStore {
  read(): Promise<Visit[]>;
  write(visits: Visit[]): Promise<void>;
}

export const MAX_VISITS = 200;
/** The longest the server takes. */
const MAX_FIELD = 2_000;
const MAX_TITLE = 1_000;

/** The word was fine and the answer did not come: a later try may bring it. */
const WORTH_KEEPING: readonly Failure[] = ["errGeneral", "errLimit", "errUnknown"];

/** Where the word was met. */
export interface Page {
  url: string | undefined;
  title: string | undefined;
}

type Found = { translations: { text: string }[] };

export function visitOf(selected: Selected, result: Result<Found>, page: Page | undefined): Omit<Visit, "at"> | null {
  if (!result.ok && !WORTH_KEEPING.includes(result.error)) return null;
  const { text, pageLang, context } = selected;
  // Our own window and local files have an address too, but nothing to come back to.
  const onSite = page?.url && /^https?:/.test(page.url);
  return {
    text,
    ...(pageLang ? { pageLang } : {}),
    ...(context ? { context } : {}),
    ...(result.ok ? { translation: result.value.translations.map((entry) => entry.text).join(", ") } : {}),
    ...(onSite ? { url: page.url, ...(page.title ? { title: page.title } : {}) } : {}),
  };
}

/** The page, scrolled to the sentence where the browser can find it; elsewhere it simply opens. */
export function linkTo({ url, context, text }: Visit): string | undefined {
  if (!url) return undefined;
  // In a text directive "-" and "," are syntax; encodeURIComponent leaves the first as it is.
  const wanted = encodeURIComponent(context ?? text).replaceAll("-", "%2D");
  const [page = url] = url.split(":~:");
  return `${page}${page.includes("#") ? "" : "#"}:~:text=${wanted}`;
}

/**
 * What the account keeps of a visit. The end of an address after "#" can carry a sign-in key, and the part
 * before the host a password; neither is needed to open the page.
 */
export function forAccount({ text, translation, context, url, title }: Visit) {
  const address = url ? new URL(url) : null;
  if (address) {
    address.hash = "";
    address.username = "";
    address.password = "";
  }
  return {
    text,
    translation: translation?.slice(0, MAX_FIELD) ?? null,
    context: context?.slice(0, MAX_FIELD) ?? null,
    // Half an address opens nothing.
    url: address && address.href.length <= MAX_FIELD ? address.href : null,
    title: title?.slice(0, MAX_TITLE) ?? null,
  };
}

/** What the toolbar window shows. */
export interface HistoryState {
  visits: Visit[];
  inAccount: boolean;
}

export function createHistory(store: HistoryStore, now: () => number = Date.now) {
  // Storage has no transactions: every read-change-write goes through here, one at a time.
  let last: Promise<unknown> = Promise.resolve();
  function update(change: (visits: Visit[]) => Visit[]): Promise<void> {
    const next = last.then(async () => store.write(change(await store.read())));
    last = next.catch(() => undefined);
    return next;
  }

  return {
    /** Newest first. The same word on the same page moves up; asked again from our window, it keeps its page. */
    async add(visit: Omit<Visit, "at">): Promise<Visit> {
      let kept: Visit = { ...visit, at: now() };
      await update((visits) => {
        const before = visits.find(({ text, url }) => text === visit.text && (!visit.url || url === visit.url));
        kept = { ...before, ...visit, at: Math.max(now(), (visits[0]?.at ?? 0) + 1) };
        return [kept, ...visits.filter((item) => item !== before)].slice(0, MAX_VISITS);
      });
      return kept;
    },
    list: () => store.read(),
    remove: (at: number) => update((visits) => visits.filter((visit) => visit.at !== at)),
    clear: () => update(() => []),
  };
}
