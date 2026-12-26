import type { Article } from "../lib/learn-types";
import { createWatch, NO_NOTICES, type Notices, noticeOf, withSaved } from "./extraction";
import type { LearnApi } from "./learn-api";
import type { Practice } from "./practice";
import { createStore, type Store } from "./store";

type Listing = Awaited<ReturnType<LearnApi["articles"]>>;
type Opened = Awaited<ReturnType<LearnApi["article"]>>;

const ERRORS: Record<string, string> = {
  already_processing: "web.learn.articles.busy",
  invalid_url: "web.learn.articles.invalidUrl",
  blocked_host: "web.learn.articles.invalidUrl",
  fetch_failed: "web.learn.articles.fetchError",
  not_html: "web.learn.articles.notArticle",
  too_large: "web.learn.articles.notArticle",
  not_an_article: "web.learn.articles.notArticle",
};

export interface ArticlesState extends Notices {
  url: string;
  busy: boolean;
  listing: Listing | null;
  /** Read, and waiting for the learner's word to take the phrases out of it. */
  pending: { article: Article; excerpt: string } | null;
  /** The one whose phrases are awaited on this page. */
  processing: number | null;
  open: Opened | null;
  gaveUp: boolean;
}

export interface Articles extends Store<ArticlesState> {
  start: () => Promise<void>;
  write: (url: string) => void;
  submit: () => Promise<void>;
  confirm: () => Promise<void>;
  cancel: () => Promise<void>;
  /** Left before its phrases were asked for: the same question again. */
  resume: (article: Article) => void;
  /** True: another page of the list is there. */
  showPage: (page: number) => Promise<boolean>;
  /** True: it was open already, and another page of it is there. */
  openArticle: (id: number, page: number) => Promise<boolean>;
  savePhrase: (id: number) => Promise<void>;
  saveAll: () => Promise<void>;
  stop: () => void;
}

/** Phrases from an article found on the web. */
export function createArticles(ports: { learnApi: LearnApi; practice: Pick<Practice, "step"> }): Articles {
  const { learnApi, practice } = ports;
  const { get, set, subscribe } = createStore<ArticlesState>({
    ...NO_NOTICES,
    url: "",
    busy: false,
    listing: null,
    pending: null,
    processing: null,
    open: null,
    gaveUp: false,
  });
  const showError = (error: unknown) => set(noticeOf(error, ERRORS));
  const isWorkedOn = () => get().listing?.articles.some(({ status }) => status === "processing") ?? false;

  // The list is what is asked for, so rows started on another visit or in the bot also turn done on their own.
  const watch = createWatch(
    async () => {
      await refresh();
      const { listing, processing } = get();
      const row = listing?.articles.find(({ id }) => id === processing);
      if (row && row.status !== "processing") {
        set({ processing: null });
        if (row.status === "completed") await openArticle(row.id, 1);
        else set({ errorKey: "web.learn.articles.failed" });
      }
      return isWorkedOn();
    },
    () => set({ processing: null, gaveUp: true }),
  );
  function beginWatch(): void {
    if (watch.begin()) set({ gaveUp: false });
  }

  async function refresh(page = get().listing?.page ?? 1): Promise<void> {
    set({ listing: await learnApi.articles(page) });
    if (isWorkedOn()) beginWatch();
  }
  async function showPage(page?: number): Promise<boolean> {
    try {
      await refresh(page);
      return true;
    } catch {
      set({ errorKey: "web.common.error" });
      return false;
    }
  }
  async function openArticle(id: number, page: number): Promise<boolean> {
    set(NO_NOTICES);
    try {
      const turned = get().open?.article.id === id;
      const open = await learnApi.article(id, page);
      set({ open });
      if (page === 1 && open.article.status === "completed") practice.step("articles", "finished");
      return turned;
    } catch (error) {
      showError(error);
      return false;
    }
  }

  return {
    get,
    subscribe,
    showPage,
    openArticle,
    stop: watch.stop,
    async start() {
      await showPage();
    },
    write: (url) => set({ url }),
    async submit() {
      set({ ...NO_NOTICES, open: null, busy: true });
      try {
        const outcome = await learnApi.submitArticle(get().url.trim());
        if (outcome.status === "existing") {
          set({ url: "" });
          await openArticle(outcome.article.id, 1);
        } else set({ pending: outcome });
      } catch (error) {
        showError(error);
      } finally {
        set({ busy: false });
      }
    },
    async confirm() {
      const id = get().pending?.article.id;
      if (id === undefined) return;
      set({ ...NO_NOTICES, busy: true });
      try {
        await learnApi.confirmArticle(id);
        practice.step("articles", "started");
        set({ pending: null, url: "", processing: id });
        await refresh(1);
        beginWatch();
      } catch (error) {
        showError(error);
      } finally {
        set({ busy: false });
      }
    },
    async cancel() {
      const left = get().pending;
      set({ pending: null });
      if (left) await learnApi.cancelArticle(left.article.id).catch(() => undefined);
    },
    resume: (article) => set({ ...NO_NOTICES, open: null, pending: { article, excerpt: "" } }),
    async savePhrase(id) {
      try {
        await learnApi.saveArticlePhrase(id);
        const { open } = get();
        if (open) set({ open: { ...open, phrases: withSaved(open.phrases, id) } });
        practice.step("articles", "saved");
      } catch (error) {
        showError(error);
      }
    },
    async saveAll() {
      const id = get().open?.article.id;
      if (id === undefined) return;
      try {
        await learnApi.saveAllArticlePhrases(id);
        const { open } = get();
        if (open?.article.id === id) set({ open: { ...open, phrases: withSaved(open.phrases) } });
        practice.step("articles", "saved");
      } catch (error) {
        showError(error);
      }
    },
  };
}
