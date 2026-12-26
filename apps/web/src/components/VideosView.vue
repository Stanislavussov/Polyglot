<template>
  <section class="space-y-4">
    <BackLink v-if="screen === null" href="/learn/" :label="t('web.nav.learn')" />
    <BackLink v-else inside href="/learn/videos/" :label="backLabel" @click.prevent="goBack" />
    <!-- Focused when one screen replaces another, so a keyboard or a screen reader starts at its top. -->
    <h1 ref="heading" tabindex="-1" class="page-title outline-none [overflow-wrap:anywhere]">{{ screen === "found" ? searchedFor : t("web.learn.videos") }}</h1>

    <form v-if="screen === null" class="flex flex-col gap-2 sm:flex-row" @submit.prevent="submit({ url: url.trim() })">
      <label class="sr-only" for="video-url">{{ t("web.learn.videos.urlLabel") }}</label>
      <input id="video-url" v-model="url" class="field" type="url" inputmode="url" :placeholder="t('web.learn.videos.urlLabel')" />
      <button type="submit" class="btn-primary shrink-0" :disabled="busy || url.trim() === ''">
        {{ t("web.learn.videos.add") }}<PaidBadge v-if="needsPlan('video')" class="!text-primary-fg" />
      </button>
    </form>

    <LimitNotice v-if="limit" :reason="limit.reason" :reset-at="limit.resetAt" />
    <p v-else-if="errorKey" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t(errorKey) }}</p>

    <VideoCard
      v-if="screen === 'pending' && pending"
      as="article"
      heading="h2"
      :title="pending.video.title ?? pending.video.url"
      :video-id="pending.video.videoId"
      :channel="pending.video.channel"
      :duration-seconds="pending.video.durationSeconds"
      :title-lang="pending.video.title ? pending.video.language : undefined"
      :meta="pending.limit === null ? null : `${t('web.learn.videos.remaining')}: ${pending.remaining}/${pending.limit}`"
    >
      <YouTubeLink :url="pending.video.url" />
      <button type="button" class="btn-secondary" :disabled="busy" @click="goBack">{{ t("web.learn.videos.cancel") }}</button>
      <button type="button" class="btn-primary" :disabled="busy" @click="confirm">{{ t("web.learn.videos.extract") }}</button>
    </VideoCard>

    <section v-else-if="screen === 'open' && open" class="space-y-4" aria-live="polite">
      <template v-if="open.video.status === 'processing'">
        <p v-if="gaveUp" class="card text-base" role="status">{{ t("web.learn.stillWorking") }}</p>
        <ExtractingPhrases v-else :label="t('web.learn.videos.processing')" :since="open.video.createdAt" />
      </template>
      <VideoCard
        as="article"
        heading="h2"
        :title="open.video.title ?? open.video.url"
        :video-id="open.video.videoId"
        :channel="open.video.channel"
        :duration-seconds="open.video.durationSeconds"
        :title-lang="open.video.title ? open.video.language : undefined"
        :meta="open.video.status === 'completed' ? `${languageName(open.video.language)} · ${t('web.learn.videos.done', { count: open.totalPhrases })}` : null"
      >
        <YouTubeLink :url="open.video.url" />
      </VideoCard>
      <PhraseSkeletons v-if="open.video.status === 'processing' && !gaveUp" />
      <p v-else-if="open.video.status === 'completed' && open.phrases.length === 0" class="card text-base">{{ t("web.learn.videos.noPhrases") }}</p>
      <ul v-else-if="open.phrases.length > 0" ref="phrasesBlock" class="scroll-mt-20 space-y-3 md:scroll-mt-6">
        <PhraseCard v-for="phrase in open.phrases" :key="phrase.id" :phrase="phrase" :lang="open.video.language" @save="savePhrase(phrase)">
          <template v-if="phrase.timestampSeconds !== null" #context><VideoMoment :url="open.video.url" :seconds="phrase.timestampSeconds" /></template>
        </PhraseCard>
      </ul>
      <div v-if="open.phrases.length > 0" class="flex flex-wrap items-center gap-2">
        <button type="button" class="btn-secondary" :disabled="open.phrases.every((p) => p.saved)" @click="saveAll">{{ t("web.learn.videos.saveAll") }}</button>
        <template v-if="open.totalPages > 1">
          <button type="button" class="btn-secondary min-w-11 px-0" :disabled="open.page <= 1" :aria-label="t('web.dictionary.previous')" @click="openVideo(open.video.id, open.page - 1)">
            <ChevronLeft class="size-4" aria-hidden="true" />
          </button>
          <span class="text-sm">{{ t("web.learn.videos.page", { page: open.page, total: open.totalPages }) }}</span>
          <button type="button" class="btn-secondary min-w-11 px-0" :disabled="open.page >= open.totalPages" :aria-label="t('web.dictionary.next')" @click="openVideo(open.video.id, open.page + 1)">
            <ChevronRight class="size-4" aria-hidden="true" />
          </button>
        </template>
      </div>
    </section>

    <section v-else-if="screen === 'found'" class="space-y-4" aria-live="polite">
      <MonsterLoader v-if="searching" compact :label="t('web.learn.videos.creators.searching')" />
      <p v-else-if="searchErrorKey" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t(searchErrorKey) }}</p>
      <p v-else-if="found.length === 0" class="card text-base">{{ t("web.learn.videos.creators.nothing") }}</p>
      <ul v-else class="space-y-3">
        <FoundVideoCard v-for="video in found" :key="video.videoId" :video="video" :title-lang="creatorLang ?? ''" :busy="busy" @choose="submit({ url: video.url })" />
      </ul>
    </section>

    <template v-else>
      <p v-if="gaveUp" class="card text-sm" role="status">{{ t("web.learn.stillWorking") }}</p>

      <!-- Drawn with the list, not before it: the creators arrive in the same answer and would push it down. -->
      <div v-if="!listing" class="card"><MonsterLoader :label="t('web.common.loading')" /></div>
      <!-- One section at a time, so none of them is a long scroll away. -->
      <div v-if="sections.length > 1" class="flex flex-wrap gap-2" role="group" :aria-label="t('web.learn.videos')">
        <ToggleChip v-for="name in sections" :key="name" class="!px-3" :pressed="section === name" @click="chosenSection = name">{{ t(`web.learn.videos.section.${name}`) }}</ToggleChip>
      </div>

      <section v-if="section === 'mine' && listing && listing.videos.length > 0" ref="mineBlock" class="scroll-mt-20 space-y-4 md:scroll-mt-6">
        <h2 class="text-2xl font-semibold">{{ t("web.learn.videos.mine") }}</h2>
        <ul class="space-y-3">
          <VideoCard
            v-for="video in listing.videos"
            :key="video.id"
            :title="video.title ?? video.url"
            :video-id="video.videoId"
            :channel="video.channel"
            :duration-seconds="video.durationSeconds"
            :title-lang="video.title ? video.language : undefined"
            :meta="videoMeta(video)"
          >
            <YouTubeLink :url="video.url" />
            <button type="button" class="btn-primary" @click="openVideo(video.id, 1)">{{ t("web.learn.videos.open") }}</button>
          </VideoCard>
        </ul>
        <nav v-if="listing.totalPages > 1" class="flex items-center justify-between gap-3 pt-2">
          <button type="button" class="btn-secondary min-w-11 px-0" :disabled="listing.page <= 1" :aria-label="t('web.dictionary.previous')" @click="showPage(listing.page - 1)">
            <ChevronLeft class="size-4" aria-hidden="true" />
          </button>
          <span class="text-sm text-ink-muted">{{ t("web.learn.videos.page", { page: listing.page, total: listing.totalPages }) }}</span>
          <button type="button" class="btn-secondary min-w-11 px-0" :disabled="listing.page >= listing.totalPages" :aria-label="t('web.dictionary.next')" @click="showPage(listing.page + 1)">
            <ChevronRight class="size-4" aria-hidden="true" />
          </button>
        </nav>
      </section>

      <section v-else-if="section === 'mine' && listing && listing.suggestions.length > 0" class="space-y-4">
        <h2 class="text-2xl font-semibold">{{ t("web.learn.videos.tryThese") }}</h2>
        <ul class="space-y-3">
          <VideoCard v-for="suggestion in listing.suggestions" :key="`${suggestion.lang}:${suggestion.index}`" :title="suggestion.title" :video-id="suggestion.videoId" :channel="suggestion.channel" :title-lang="suggestion.lang" :meta="languageName(suggestion.lang)" :recommended="suggestion.recommended || (suggestion.videoId !== null && isLiked(suggestion.videoId, suggestion.liked))">
            <LikeButton v-if="suggestion.videoId" class="-ml-3 mr-auto" :id="suggestion.videoId" :known="suggestion.liked" :name="suggestion.title" />
            <YouTubeLink :url="suggestion.url" />
            <button type="button" class="btn-primary" :disabled="busy" @click="submit({ suggestion })">{{ t("web.learn.videos.creators.choose") }}</button>
          </VideoCard>
        </ul>
      </section>

      <div v-if="section !== 'mine' && listing && listing.creators.length > 1">
        <label class="mb-1 block text-sm font-medium" for="video-creator-lang">{{ t("web.learn.videos.creators.chooseLang") }}</label>
        <AppSelect id="video-creator-lang" v-model="creatorLang" :options="listing.creators.map(({ lang }) => ({ value: lang, label: languageName(lang), lang }))" />
      </div>

      <section v-if="section === 'fresh'" class="space-y-4" aria-live="polite">
        <h2 class="text-2xl font-semibold">{{ t("web.learn.videos.fresh.title") }}</h2>
        <p class="text-base text-ink-muted">{{ t("web.learn.videos.fresh.intro") }}</p>
        <MonsterLoader v-if="choosingFresh" compact :label="t('web.learn.videos.creators.searching')" />
        <p v-else-if="shownFresh.length === 0" class="card text-base">{{ t("web.learn.videos.creators.nothing") }}</p>
        <ul v-else class="space-y-3">
          <FoundVideoCard v-for="video in shownFresh" :key="video.videoId" :video="video" :title-lang="creatorLang ?? ''" :busy="busy" @choose="submit({ url: video.url })" />
        </ul>
        <button v-if="!choosingFresh && hiddenFresh > 0" type="button" class="btn-secondary" @click="showMore('fresh', FRESH_SHOWN, $event)">{{ t("web.translate.showMore") }}</button>
      </section>

      <section v-if="section === 'creators' && listing" class="space-y-4">
        <h2 class="text-2xl font-semibold">{{ t("web.learn.videos.creators.title") }}</h2>
        <p class="text-base text-ink-muted">{{ t("web.learn.videos.creators.intro") }}</p>
        <section v-for="group in shownGroups" :key="group.group" class="space-y-3">
          <h3 class="flex items-center gap-2 text-xl font-semibold">
            <component :is="GROUP_ICONS[group.group]" class="size-5 text-ink-muted" aria-hidden="true" />{{ t(`web.learn.videos.creators.group.${group.group}`) }}
          </h3>
          <p v-if="group.group === 'recommended'" class="text-base text-ink-muted">{{ t("web.learn.videos.recommend.intro") }}</p>
          <ul v-if="group.creators.length > 0" class="grid gap-3 sm:grid-cols-2">
            <li v-for="creator in creatorsOf(group)" :key="creator.id" class="card flex items-center gap-1 !py-2 !pl-2 !pr-2">
              <button type="button" class="state-layer flex min-h-16 min-w-0 flex-1 items-center gap-4 self-stretch rounded-2xl p-2 text-left" @click="search({ creator: creator.id }, creator.name)">
                <ChannelAvatar class="size-12 text-xl" :name="creator.name" :url="creator.avatarUrl" />
                <span class="min-w-0 [overflow-wrap:anywhere]">
                  <span class="block text-xl font-semibold">{{ creator.name }}</span>
                  <span v-if="creator.about" class="block text-sm text-ink-muted">{{ creator.about }}</span>
                  <RecommendedMark v-if="creator.recommended || isLiked(creator.channelId, creator.liked)" />
                </span>
              </button>
              <LikeButton :id="creator.channelId" :known="creator.liked" :name="creator.name" />
            </li>
          </ul>
          <button
            v-if="creatorsOf(group).length < group.creators.length"
            type="button"
            class="btn-secondary"
            :aria-label="`${t('web.translate.showMore')}: ${t(`web.learn.videos.creators.group.${group.group}`)}`"
            @click="showMore(group.group, CREATORS_SHOWN, $event)"
          >{{ t("web.translate.showMore") }}</button>
          <RecommendChannel v-if="group.group === 'recommended' && creatorLang" :lang="creatorLang" @recommended="showRecommended" />
        </section>
        <form class="flex flex-col gap-2 sm:flex-row" @submit.prevent="search({ q: freeQuery.trim() }, freeQuery.trim())">
          <label class="sr-only" for="video-free-query">{{ t("web.learn.videos.creators.searchLabel") }}</label>
          <input id="video-free-query" v-model="freeQuery" class="field" type="search" :placeholder="t('web.learn.videos.creators.searchLabel')" />
          <button type="submit" class="btn-secondary shrink-0" :disabled="freeQuery.trim() === ''">{{ t("web.learn.videos.creators.search") }}</button>
        </form>
      </section>
    </template>
  </section>
</template>

<script setup lang="ts">
import BackLink from "./BackLink.vue";
import { ChevronLeft, ChevronRight, Clapperboard, CookingPot, FlaskConical, Gamepad2, Languages, Mic, Star } from "lucide-vue-next";
import { type Component, computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { ApiError } from "../lib/api-error";
import { openAddress } from "../lib/came-from";
import { t } from "../vue/i18n";
import { practiceStep } from "../vue/practice-log";
import type { FoundVideo, VideoCreator, VideoCreatorGroupId, VideoCreatorLang, Video, VideoPhrase, VideoSuggestion } from "../lib/learn-types";
import { learnApi } from "../platform/learn-api";
import { isLiked } from "../lib/suggestion-likes";
import { languageName } from "../vue/settings";
import { scrollToBlock } from "../vue/scroll-to-block";
import AppSelect from "./AppSelect.vue";
import ChannelAvatar from "./ChannelAvatar.vue";
import ExtractingPhrases from "./ExtractingPhrases.vue";
import FoundVideoCard from "./FoundVideoCard.vue";
import { needsPlan, showPlansFor } from "../vue/paid-features";
import PaidBadge from "./PaidBadge.vue";
import LimitNotice from "./LimitNotice.vue";
import PhraseCard from "./PhraseCard.vue";
import PhraseSkeletons from "./PhraseSkeletons.vue";
import MonsterLoader from "./MonsterLoader.vue";
import LikeButton from "./LikeButton.vue";
import RecommendChannel from "./RecommendChannel.vue";
import RecommendedMark from "./RecommendedMark.vue";
import ToggleChip from "./ToggleChip.vue";
import VideoCard from "./VideoCard.vue";
import VideoMoment from "./VideoMoment.vue";
import YouTubeLink from "./YouTubeLink.vue";
import { pollLoop } from "../lib/poll-loop";

const POLL_MS = 3000;
// About ten minutes: past that the job is stuck or slow, and the page stops asking until the next visit.
const MAX_POLLS = 200;

type Listing = Awaited<ReturnType<typeof learnApi.videos>>;
type Opened = Awaited<ReturnType<typeof learnApi.video>>;

const url = ref("");
const busy = ref(false);
const listing = ref<Listing | null>(null);
const pending = ref<{ video: Video; remaining: number | null; limit: number | null } | null>(null);
const processing = ref<number | null>(null);
const open = ref<Opened | null>(null);
const limit = ref<{ reason?: "plan" | "daily_ceiling"; resetAt?: string } | null>(null);
const errorKey = ref<string | null>(null);
const creatorLang = ref<string | undefined>(undefined);
const freeQuery = ref("");
const shownCreators = computed(() => listing.value?.creators.find((entry) => entry.lang === creatorLang.value));

type Section = "mine" | "fresh" | "creators";
const sections = computed<Section[]>(() => {
  if (!listing.value) return [];
  const { videos, suggestions, creators } = listing.value;
  return [
    ...(videos.length > 0 || suggestions.length > 0 ? (["mine"] as const) : []),
    ...(creators.length > 0 ? (["fresh", "creators"] as const) : []),
  ];
});
const chosenSection = ref<Section>("mine");
const section = computed(() => (sections.value.includes(chosenSection.value) ? chosenSection.value : sections.value[0]));

const CREATORS_SHOWN = 4;
const FRESH_SHOWN = 3;
/** What "Show more" was pressed on: a topic, or the day's videos. */
const opened = ref(new Set<VideoCreatorGroupId | "fresh">());

// Written or chosen while this page is open; the next listing already carries them.
const abouts = ref<Record<string, Record<string, string>>>({});
const fresh = ref<Record<string, FoundVideo[]>>({});
const choosing = ref(new Set<string>());
const shownGroups = computed(() =>
  (shownCreators.value?.groups ?? []).map(({ group, creators }) => ({
    group,
    creators: creators.map((creator) => ({
      ...creator,
      about: creator.about ?? abouts.value[creatorLang.value ?? ""]?.[creator.id] ?? null,
    })),
  })),
);
const freshOfLang = computed(() => shownCreators.value?.fresh ?? fresh.value[creatorLang.value ?? ""] ?? []);
const shownFresh = computed(() => (opened.value.has("fresh") ? freshOfLang.value : freshOfLang.value.slice(0, FRESH_SHOWN)));
const hiddenFresh = computed(() => freshOfLang.value.length - shownFresh.value.length);
const choosingFresh = computed(() => choosing.value.has(creatorLang.value ?? ""));

/** Both are extras: a failure leaves the page as it is, and the next visit asks again. */
async function askForMissing(spoken: string): Promise<void> {
  const entry = shownCreators.value;
  if (!entry) return;
  if (entry.fresh === null && !fresh.value[spoken] && !choosing.value.has(spoken)) {
    choosing.value.add(spoken);
    learnApi
      .freshVideos(spoken)
      .then(({ videos }) => {
        fresh.value[spoken] = videos;
      })
      .catch(() => undefined)
      .finally(() => choosing.value.delete(spoken));
  }
  if (!abouts.value[spoken] && entry.groups.some(({ creators }) => creators.some(({ about }) => about === null))) {
    abouts.value[spoken] = {};
    learnApi
      .creatorAbouts(spoken)
      .then((answer) => {
        abouts.value[spoken] = answer.abouts;
      })
      .catch(() => undefined);
  }
}
watch(creatorLang, (spoken) => {
  opened.value.clear();
  if (spoken) void askForMissing(spoken);
});

/** The recommended are all shown; of our own groups the first few. */
function creatorsOf({ group, creators }: VideoCreatorLang["groups"][number]): VideoCreator[] {
  return group === "recommended" || opened.value.has(group) ? creators : creators.slice(0, CREATORS_SHOWN);
}

/** The new channel is in the list, and nobody has written what it is about yet. */
async function showRecommended(): Promise<void> {
  const spoken = creatorLang.value;
  await refresh().catch(() => undefined);
  if (!spoken) return;
  delete abouts.value[spoken];
  await askForMissing(spoken);
}

/** The button goes away, so the focus moves on to the first item it brought. */
async function showMore(what: VideoCreatorGroupId | "fresh", shown: number, event: MouseEvent): Promise<void> {
  const list = (event.currentTarget as HTMLElement).previousElementSibling;
  opened.value.add(what);
  await nextTick();
  list?.children[shown]?.querySelector<HTMLElement>("a, button")?.focus();
}

const GROUP_ICONS: Record<VideoCreatorGroupId, Component> = {
  recommended: Star,
  life: CookingPot,
  talk: Mic,
  knowledge: FlaskConical,
  leisure: Clapperboard,
  languages: Languages,
  streamers: Gamepad2,
};
const found = ref<FoundVideo[]>([]);
const searchedFor = ref("");
const searching = ref(false);
const searchErrorKey = ref<string | null>(null);
const gaveUp = ref(false);
const mineBlock = ref<HTMLElement | null>(null);
const phrasesBlock = ref<HTMLElement | null>(null);

type Screen = "found" | "pending" | "open";
// One thing at a time: what is opened takes the page over, and the browser's Back returns to where it was opened.
const trail = ref<{ screen: Screen; from: number }[]>([]);
const screen = computed<Screen | null>(() => trail.value.at(-1)?.screen ?? null);
const heading = ref<HTMLElement | null>(null);
const backLabel = computed(() => (trail.value.at(-2)?.screen === "found" ? searchedFor.value : t("web.learn.videos")));

async function shown(top: number): Promise<void> {
  await nextTick();
  heading.value?.focus({ preventScroll: true });
  window.scrollTo({ top, behavior: "instant" });
}

function enter(next: Screen): void {
  if (screen.value === next) return;
  openAddress(window.location.href);
  trail.value = [...trail.value, { screen: next, from: window.scrollY }];
  void shown(0);
}

const goBack = (): void => window.history.back();

/** The same step of the trail turns into another screen: Back still leads to where the video was picked. */
function become(next: Screen): void {
  trail.value = trail.value.map((step, i, all) => (i === all.length - 1 ? { ...step, screen: next } : step));
  void shown(0);
}

function onPopState(): void {
  const left = trail.value.at(-1);
  if (!left) return;
  clearNotices();
  trail.value = trail.value.slice(0, -1);
  if (left.screen === "pending") void leavePending();
  void shown(left.from);
}

function videoMeta(video: Video): string | null {
  if (video.status === "processing") return t("web.learn.videos.status.processing");
  return languageName(video.language);
}

function clearNotices(): void {
  limit.value = null;
  errorKey.value = null;
}

const ERRORS: Record<string, string> = {
  video_limit: "web.learn.videos.limit",
  already_processing: "web.learn.videos.busy",
  metadata_failed: "web.learn.videos.metadataError",
  invalid_url: "web.learn.videos.onlyYouTube",
};

function showError(err: unknown): void {
  if (err instanceof ApiError && err.code === "limit") {
    limit.value = { reason: err.body.reason as "plan" | "daily_ceiling", resetAt: err.body.resetAt };
    return;
  }
  if (err instanceof ApiError && err.code === "video_limit" && needsPlan("video")) {
    showPlansFor("video");
    return;
  }
  errorKey.value = (err instanceof ApiError && err.code && ERRORS[err.code]) || "web.common.error";
}

async function refresh(page = listing.value?.page ?? 1): Promise<void> {
  listing.value = await learnApi.videos(page);
  if (listing.value.videos.some((video) => video.status === "processing")) watchProcessing();
  const langs = listing.value.creators.map((entry) => entry.lang);
  if (!creatorLang.value || !langs.includes(creatorLang.value)) creatorLang.value = langs[0];
}

async function showPage(page: number): Promise<void> {
  try {
    await refresh(page);
    await scrollToBlock(() => mineBlock.value);
  } catch {
    errorKey.value = "web.common.error";
  }
}

// Back during a search and another pick: only the last one's answer may land.
let searches = 0;

async function search(by: { creator: string } | { q: string }, name: string): Promise<void> {
  const spoken = creatorLang.value;
  if (!spoken) return;
  clearNotices();
  const asked = ++searches;
  searchedFor.value = name;
  searchErrorKey.value = null;
  searching.value = true;
  enter("found");
  try {
    const { videos } = await learnApi.searchVideos(spoken, by);
    if (asked === searches) found.value = videos;
  } catch {
    if (asked === searches) searchErrorKey.value = "web.learn.videos.creators.failed";
  } finally {
    if (asked === searches) searching.value = false;
  }
}

async function submit(body: { url: string } | { suggestion: VideoSuggestion }): Promise<void> {
  clearNotices();
  // A suggested video still goes to the server: every plan can try one.
  if ("url" in body && needsPlan("video")) {
    showPlansFor("video");
    return;
  }
  busy.value = true;
  try {
    const payload = "url" in body ? body : { suggestion: { lang: body.suggestion.lang, index: body.suggestion.index } };
    const outcome = await learnApi.submitVideo(payload);
    if (outcome.status === "existing") await openVideo(outcome.video.id, 1);
    else {
      pending.value = outcome;
      enter("pending");
    }
  } catch (err) {
    showError(err);
  } finally {
    busy.value = false;
  }
}

async function confirm(): Promise<void> {
  const video = pending.value?.video;
  if (!video || busy.value) return;
  clearNotices();
  busy.value = true;
  try {
    await learnApi.confirmVideo(video.id);
    practiceStep("videos", "started");
    url.value = "";
    // Left with Back while the answer was on its way: the video goes on in the list.
    if (screen.value === "pending" && pending.value?.video.id === video.id) {
      pending.value = null;
      // The work begins now, not when the video was picked.
      const started: Video = { ...video, status: "processing", createdAt: new Date().toISOString() };
      open.value = { video: started, page: 1, totalPages: 1, totalPhrases: 0, phrases: [] };
      become("open");
    }
    processing.value = video.id;
    watchProcessing();
    // The list behind this page; the poll brings it too if this one fails.
    void refresh(1).catch(() => undefined);
  } catch (err) {
    showError(err);
  } finally {
    busy.value = false;
  }
}

// A video left before Extract was never wanted: it is put away, and can be picked again.
async function leavePending(): Promise<void> {
  const left = pending.value;
  pending.value = null;
  if (left) await learnApi.cancelVideo(left.video.id).catch(() => undefined);
}

const isOpen = (id: number): boolean => screen.value === "open" && open.value?.video.id === id;

/** The awaited video is done: its page, if still open, fills in place; from anywhere else the list already says so. */
async function settle(id: number): Promise<void> {
  const answer = await learnApi.video(id, 1);
  if (answer.video.status === "processing") return;
  if (processing.value === id) processing.value = null;
  if (answer.video.status === "failed") errorKey.value = "web.learn.videos.failed";
  if (!isOpen(id)) return;
  open.value = answer;
  if (answer.video.status === "completed") practiceStep("videos", "finished");
}

// The list is what is polled, so rows started on another visit or in the bot also turn done on their own.
const poll = pollLoop(
  async () => {
    await refresh();
    const watched = processing.value;
    const listed = listing.value?.videos ?? [];
    // A failed one is not in the list, and one on another page is not either: only the video itself tells.
    if (watched !== null && listed.find((video) => video.id === watched)?.status !== "processing") await settle(watched);
    polling = processing.value !== null || listed.some((video) => video.status === "processing");
    return polling;
  },
  {
    intervalMs: POLL_MS,
    maxTries: MAX_POLLS,
    onGiveUp: () => {
      polling = false;
      processing.value = null;
      gaveUp.value = true;
    },
  },
);
let polling = false;

function watchProcessing(): void {
  if (polling) return;
  polling = true;
  gaveUp.value = false;
  poll.start();
}

async function openVideo(id: number, page: number): Promise<void> {
  clearNotices();
  try {
    const turned = isOpen(id);
    open.value = await learnApi.video(id, page);
    if (turned) void scrollToBlock(() => phrasesBlock.value);
    else if (screen.value === "open") void shown(0);
    else enter("open");
    const { status } = open.value.video;
    if (page === 1 && status === "completed") practiceStep("videos", "finished");
    if (status === "failed") errorKey.value = "web.learn.videos.failed";
    if (status === "processing") {
      processing.value = id;
      watchProcessing();
    }
  } catch (err) {
    showError(err);
  }
}

async function savePhrase(phrase: VideoPhrase): Promise<void> {
  try {
    await learnApi.saveVideoPhrase(phrase.id);
    phrase.saved = true;
    practiceStep("videos", "saved");
  } catch (err) {
    showError(err);
  }
}

async function saveAll(): Promise<void> {
  const current = open.value;
  if (!current) return;
  try {
    await learnApi.saveAllVideoPhrases(current.video.id);
    for (const phrase of current.phrases) phrase.saved = true;
    practiceStep("videos", "saved");
  } catch (err) {
    showError(err);
  }
}

onMounted(() => {
  window.addEventListener("popstate", onPopState);
  // The browser would scroll after `shown` does, to where the home screen stood when it was left.
  window.history.scrollRestoration = "manual";
  refresh().catch(() => {
    errorKey.value = "web.common.error";
  });
});
onBeforeUnmount(() => {
  poll.stop();
  window.removeEventListener("popstate", onPopState);
  window.history.scrollRestoration = "auto";
});
</script>
