import type {
  FoundVideo,
  Video,
  VideoCreator,
  VideoCreatorGroupId,
  VideoCreatorLang,
  VideoSuggestion,
} from "../lib/learn-types";
import type { Access } from "./access";
import { createWatch, NO_NOTICES, type Notices, noticeOf, withSaved } from "./extraction";
import type { LearnApi } from "./learn-api";
import type { Offers } from "./offers";
import type { Clock } from "./ports";
import type { Practice } from "./practice";
import { createStore, type Store } from "./store";

type Listing = Awaited<ReturnType<LearnApi["videos"]>>;
type Opened = Awaited<ReturnType<LearnApi["video"]>>;

/** What takes the page over: what a search found, the question before the work begins, a video with its phrases. */
export type VideoScreen = "found" | "pending" | "open";
export type VideoSection = "mine" | "fresh" | "creators";
/** What "Show more" stands under: a topic, or the day's videos. */
export type VideoShelf = VideoCreatorGroupId | "fresh";

export const CREATORS_SHOWN = 4;
export const FRESH_SHOWN = 3;

const ERRORS: Record<string, string> = {
  video_limit: "web.learn.videos.limit",
  already_processing: "web.learn.videos.busy",
  metadata_failed: "web.learn.videos.metadataError",
  invalid_url: "web.learn.videos.onlyYouTube",
};

export interface VideosState extends Notices {
  url: string;
  busy: boolean;
  listing: Listing | null;
  pending: { video: Video; remaining: number | null; limit: number | null } | null;
  /** The one whose phrases are awaited on this page. */
  processing: number | null;
  open: Opened | null;
  gaveUp: boolean;
  /** One thing at a time: what is opened takes the page over, and Back returns to where it was opened. */
  trail: readonly VideoScreen[];
  chosenSection: VideoSection;
  creatorLang: string | undefined;
  unfolded: ReadonlySet<VideoShelf>;
  /** By language, written or chosen while this page is open; the next listing already carries them. */
  abouts: Readonly<Record<string, Readonly<Record<string, string>>>>;
  fresh: Readonly<Record<string, readonly FoundVideo[]>>;
  choosing: ReadonlySet<string>;
  query: string;
  searchedFor: string;
  searching: boolean;
  found: readonly FoundVideo[];
  searchErrorKey: string | null;
}

export const videoScreen = ({ trail }: VideosState): VideoScreen | null => trail.at(-1) ?? null;

export function videoSections({ listing }: VideosState): VideoSection[] {
  if (!listing) return [];
  const { videos, suggestions, creators } = listing;
  return [
    ...(videos.length > 0 || suggestions.length > 0 ? (["mine"] as const) : []),
    ...(creators.length > 0 ? (["fresh", "creators"] as const) : []),
  ];
}
export function videoSection(state: VideosState): VideoSection | undefined {
  const sections = videoSections(state);
  return sections.includes(state.chosenSection) ? state.chosenSection : sections[0];
}

const ofLang = ({ listing, creatorLang }: VideosState) => listing?.creators.find(({ lang }) => lang === creatorLang);

export interface CreatorGroup {
  group: VideoCreatorGroupId;
  creators: readonly VideoCreator[];
  /** There are more of them under "Show more". */
  folded: boolean;
}
export function creatorGroups(state: VideosState): CreatorGroup[] {
  const abouts = state.abouts[state.creatorLang ?? ""];
  return (ofLang(state)?.groups ?? []).map(({ group, creators }) => {
    // The recommended are all shown; of our own groups the first few.
    const shown = group === "recommended" || state.unfolded.has(group) ? creators : creators.slice(0, CREATORS_SHOWN);
    return {
      group,
      creators: shown.map((creator) => ({ ...creator, about: creator.about ?? abouts?.[creator.id] ?? null })),
      folded: shown.length < creators.length,
    };
  });
}

/** The day's videos of the chosen language; `choosing`: they are being picked right now. */
export function freshVideos(state: VideosState): { shown: readonly FoundVideo[]; folded: boolean; choosing: boolean } {
  const lang = state.creatorLang ?? "";
  const all = ofLang(state)?.fresh ?? state.fresh[lang] ?? [];
  const shown = state.unfolded.has("fresh") ? all : all.slice(0, FRESH_SHOWN);
  return { shown, folded: shown.length < all.length, choosing: state.choosing.has(lang) };
}

export interface Videos extends Store<VideosState> {
  start: () => Promise<void>;
  write: (url: string) => void;
  ask: (query: string) => void;
  chooseSection: (section: VideoSection) => void;
  chooseLang: (lang: string | undefined) => void;
  unfold: (shelf: VideoShelf) => void;
  /** Adding a video by its link opens the plans instead. */
  needsPlan: () => boolean;
  submit: (what: { url: string } | { suggestion: VideoSuggestion }) => Promise<void>;
  confirm: () => Promise<void>;
  search: (by: { creator: string } | { q: string }, name: string) => Promise<void>;
  /** One screen of the trail back. */
  back: () => void;
  /** True: another page of the list is there. */
  showPage: (page: number) => Promise<boolean>;
  /** True: it was open already, and another page of it is there. */
  openVideo: (id: number, page: number) => Promise<boolean>;
  savePhrase: (id: number) => Promise<void>;
  saveAll: () => Promise<void>;
  /** The new channel is in the list, and nobody has written what it is about yet. */
  showRecommended: () => Promise<void>;
  stop: () => void;
}

/** Phrases from a video on YouTube. */
export function createVideos(ports: {
  learnApi: LearnApi;
  practice: Pick<Practice, "step">;
  access: Pick<Access, "opensPlans">;
  offers: Pick<Offers, "show">;
  clock: Clock;
}): Videos {
  const { learnApi, practice, access, offers, clock } = ports;
  const { get, set, subscribe } = createStore<VideosState>({
    ...NO_NOTICES,
    url: "",
    busy: false,
    listing: null,
    pending: null,
    processing: null,
    open: null,
    gaveUp: false,
    trail: [],
    chosenSection: "mine",
    creatorLang: undefined,
    unfolded: new Set(),
    abouts: {},
    fresh: {},
    choosing: new Set(),
    query: "",
    searchedFor: "",
    searching: false,
    found: [],
    searchErrorKey: null,
  });
  const needsPlan = () => access.opensPlans("video");
  const screen = () => videoScreen(get());
  const isOpen = (id: number) => screen() === "open" && get().open?.video.id === id;

  function showError(error: unknown): void {
    const notice = noticeOf(error, ERRORS);
    if (notice.errorKey === ERRORS.video_limit && needsPlan()) offers.show("video");
    else set(notice);
  }
  function enter(next: VideoScreen): void {
    if (screen() !== next) set({ trail: [...get().trail, next] });
  }

  /** Both are extras: a failure leaves the page as it is, and the next visit asks again. */
  function askForMissing(lang: string): void {
    const entry = ofLang(get());
    if (!entry) return;
    if (entry.fresh === null && !get().fresh[lang] && !get().choosing.has(lang)) void chooseFresh(lang);
    const unwritten = ({ creators }: VideoCreatorLang["groups"][number]) =>
      creators.some(({ about }) => about === null);
    if (!get().abouts[lang] && entry.groups.some(unwritten)) void writeAbouts(lang);
  }
  async function chooseFresh(lang: string): Promise<void> {
    set({ choosing: new Set(get().choosing).add(lang) });
    try {
      const { videos } = await learnApi.freshVideos(lang);
      set({ fresh: { ...get().fresh, [lang]: videos } });
    } catch {
      // Asked again when the language is chosen again.
    }
    set({ choosing: new Set([...get().choosing].filter((other) => other !== lang)) });
  }
  async function writeAbouts(lang: string): Promise<void> {
    const keep = (abouts: Record<string, string>) => set({ abouts: { ...get().abouts, [lang]: abouts } });
    keep({});
    try {
      keep((await learnApi.creatorAbouts(lang)).abouts);
    } catch {
      // The creators stand without a line about them.
    }
  }

  function chooseLang(lang: string | undefined): void {
    if (lang === get().creatorLang) return;
    set({ creatorLang: lang, unfolded: new Set() });
    if (lang) askForMissing(lang);
  }

  async function refresh(page = get().listing?.page ?? 1): Promise<void> {
    const listing = await learnApi.videos(page);
    set({ listing });
    if (listing.videos.some(({ status }) => status === "processing")) beginWatch();
    const { creatorLang } = get();
    if (!listing.creators.some(({ lang }) => lang === creatorLang)) chooseLang(listing.creators[0]?.lang);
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

  /** The awaited video is done: its page, if still open, fills in place; from anywhere else the list already says so. */
  async function settle(id: number): Promise<void> {
    const answer = await learnApi.video(id, 1);
    const { status } = answer.video;
    if (status === "processing") return;
    if (get().processing === id) set({ processing: null });
    if (status === "failed") set({ errorKey: "web.learn.videos.failed" });
    if (!isOpen(id)) return;
    set({ open: answer });
    if (status === "completed") practice.step("videos", "finished");
  }

  // The list is what is asked for, so rows started on another visit or in the bot also turn done on their own.
  const watch = createWatch(
    async () => {
      await refresh();
      const { listing, processing } = get();
      const isWorkedOn = (id: number) =>
        listing?.videos.some((video) => video.id === id && video.status === "processing") ?? false;
      // A failed one is not in the list, and one on another page is not either: only the video itself tells.
      if (processing !== null && !isWorkedOn(processing)) await settle(processing);
      return get().processing !== null || (listing?.videos.some(({ id }) => isWorkedOn(id)) ?? false);
    },
    () => set({ processing: null, gaveUp: true }),
  );
  function beginWatch(): void {
    if (watch.begin()) set({ gaveUp: false });
  }

  async function openVideo(id: number, page: number): Promise<boolean> {
    set(NO_NOTICES);
    try {
      const turned = isOpen(id);
      const open = await learnApi.video(id, page);
      set({ open });
      enter("open");
      const { status } = open.video;
      if (page === 1 && status === "completed") practice.step("videos", "finished");
      if (status === "failed") set({ errorKey: "web.learn.videos.failed" });
      if (status === "processing") {
        set({ processing: id });
        beginWatch();
      }
      return turned;
    } catch (error) {
      showError(error);
      return false;
    }
  }

  // Back during a search and another pick: only the last one's answer may land.
  let searches = 0;

  return {
    get,
    subscribe,
    needsPlan,
    chooseLang,
    showPage,
    openVideo,
    stop: watch.stop,
    async start() {
      await showPage();
    },
    write: (url) => set({ url }),
    ask: (query) => set({ query }),
    chooseSection: (chosenSection) => set({ chosenSection }),
    unfold: (shelf) => set({ unfolded: new Set(get().unfolded).add(shelf) }),
    async submit(what) {
      set(NO_NOTICES);
      // A suggested video still goes to the server: every plan can try one.
      if ("url" in what && needsPlan()) return offers.show("video");
      set({ busy: true });
      try {
        const outcome = await learnApi.submitVideo(
          "url" in what ? what : { suggestion: { lang: what.suggestion.lang, index: what.suggestion.index } },
        );
        if (outcome.status === "existing") await openVideo(outcome.video.id, 1);
        else {
          set({ pending: outcome });
          enter("pending");
        }
      } catch (error) {
        showError(error);
      } finally {
        set({ busy: false });
      }
    },
    async confirm() {
      const video = get().pending?.video;
      if (!video || get().busy) return;
      set({ ...NO_NOTICES, busy: true });
      try {
        await learnApi.confirmVideo(video.id);
        practice.step("videos", "started");
        set({ url: "" });
        // Left with Back while the answer was on its way: the video goes on in the list.
        if (screen() === "pending" && get().pending?.video.id === video.id) {
          // The work begins now, not when the video was picked.
          const createdAt = new Date(clock.now()).toISOString();
          const started: Video = { ...video, status: "processing", createdAt };
          set({
            pending: null,
            open: { video: started, page: 1, totalPages: 1, totalPhrases: 0, phrases: [] },
            // The same step of the trail turns into another screen: Back still leads to where the video was picked.
            trail: [...get().trail.slice(0, -1), "open"],
          });
        }
        set({ processing: video.id });
        beginWatch();
        // The list behind this page; the watch brings it too if this one fails.
        void refresh(1).catch(() => undefined);
      } catch (error) {
        showError(error);
      } finally {
        set({ busy: false });
      }
    },
    async search(by, name) {
      const lang = get().creatorLang;
      if (!lang) return;
      const asked = ++searches;
      set({ ...NO_NOTICES, searchedFor: name, searchErrorKey: null, searching: true });
      enter("found");
      try {
        const { videos } = await learnApi.searchVideos(lang, by);
        if (asked === searches) set({ found: videos, searching: false });
      } catch {
        if (asked === searches) set({ searchErrorKey: "web.learn.videos.creators.failed", searching: false });
      }
    },
    back() {
      const { trail, pending } = get();
      const left = trail.at(-1);
      if (!left) return;
      set({ ...NO_NOTICES, trail: trail.slice(0, -1) });
      if (left !== "pending" || !pending) return;
      set({ pending: null });
      // Left before its phrases were asked for, it was never wanted: it is put away, and can be picked again.
      void learnApi.cancelVideo(pending.video.id).catch(() => undefined);
    },
    async savePhrase(id) {
      try {
        await learnApi.saveVideoPhrase(id);
        const { open } = get();
        if (open) set({ open: { ...open, phrases: withSaved(open.phrases, id) } });
        practice.step("videos", "saved");
      } catch (error) {
        showError(error);
      }
    },
    async saveAll() {
      const id = get().open?.video.id;
      if (id === undefined) return;
      try {
        await learnApi.saveAllVideoPhrases(id);
        const { open } = get();
        if (open?.video.id === id) set({ open: { ...open, phrases: withSaved(open.phrases) } });
        practice.step("videos", "saved");
      } catch (error) {
        showError(error);
      }
    },
    async showRecommended() {
      const lang = get().creatorLang;
      await refresh().catch(() => undefined);
      if (!lang) return;
      const { [lang]: _, ...abouts } = get().abouts;
      set({ abouts });
      askForMissing(lang);
    },
  };
}
