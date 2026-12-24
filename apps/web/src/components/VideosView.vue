<template>
  <section class="space-y-4">
    <BackLink href="/learn/" :label="t('web.learn.back')" />
    <h1 class="page-title">{{ t("web.learn.videos") }}</h1>

    <form class="flex flex-col gap-2 sm:flex-row" @submit.prevent="submit({ url: url.trim() })">
      <label class="sr-only" for="video-url">{{ t("web.learn.videos.urlLabel") }}</label>
      <input id="video-url" v-model="url" class="field" type="url" inputmode="url" :placeholder="t('web.learn.videos.urlLabel')" />
      <button type="submit" class="btn-primary shrink-0" :disabled="busy || url.trim() === ''">
        {{ t("web.learn.videos.extract") }}<PaidBadge v-if="needsPlan('video')" class="!bg-primary-fg !text-primary" />
      </button>
    </form>

    <LimitNotice v-if="limit" :reason="limit.reason" :reset-at="limit.resetAt" />
    <p v-else-if="errorKey" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t(errorKey) }}</p>

    <article v-if="pending" class="card space-y-3">
      <h2 class="font-semibold">{{ pending.video.title }}</h2>
      <p v-if="pending.video.durationSeconds || pending.limit !== null" class="text-sm text-ink-muted">
        {{ t("web.learn.videos.duration") }}: {{ duration(pending.video.durationSeconds) }}
        <template v-if="pending.limit !== null"> · {{ t("web.learn.videos.remaining") }}: {{ pending.remaining }}/{{ pending.limit }}</template>
      </p>
      <div class="flex flex-wrap gap-2">
        <button type="button" class="btn-primary" :disabled="busy" @click="confirm">{{ t("web.learn.videos.extract") }}</button>
        <button type="button" class="btn-secondary" :disabled="busy" @click="cancel">{{ t("web.learn.videos.cancel") }}</button>
        <YouTubeLink :url="pending.video.url" />
      </div>
    </article>

    <p v-if="processing" class="card flex items-center gap-2 text-sm" role="status">
      <Loader2 class="size-4 animate-spin" aria-hidden="true" />{{ t("web.learn.videos.processing") }}
    </p>
    <p v-else-if="gaveUp" class="card text-sm" role="status">{{ t("web.learn.stillWorking") }}</p>

    <article v-if="open" class="card space-y-3" aria-live="polite">
      <h2 class="font-semibold">
        <a :href="open.video.url" target="_blank" rel="noopener noreferrer" class="hover:underline">{{ open.video.title }}</a>
      </h2>
      <p v-if="open.phrases.length === 0" class="text-sm">{{ t("web.learn.videos.noPhrases") }}</p>
      <ul class="space-y-2">
        <li v-for="phrase in open.phrases" :key="phrase.id" class="flex items-start justify-between gap-3 rounded-2xl bg-surface-muted px-4 py-3 text-sm">
          <div class="min-w-0 space-y-1">
            <p class="font-semibold">{{ phrase.emoji }} {{ phrase.phrase }} <span v-if="phrase.nativeTranslation" class="font-normal">— {{ phrase.nativeTranslation }}</span></p>
            <p v-if="phrase.context" class="italic text-ink-muted">{{ phrase.context }}</p>
          </div>
          <button type="button" class="btn-secondary shrink-0" :disabled="phrase.saved" @click="savePhrase(phrase)">
            {{ phrase.saved ? t("web.common.saved") : t("web.common.save") }}
          </button>
        </li>
      </ul>
      <div class="flex flex-wrap items-center gap-2">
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
    </article>

    <!-- Drawn with the list, not before it: the creators arrive in the same answer and would push it down. -->
    <div v-if="!listing" class="card"><MonsterLoader :label="t('web.common.loading')" /></div>
    <section v-if="listing && listing.videos.length > 0" class="space-y-4">
      <h2 class="text-2xl font-semibold">{{ t("web.learn.videos.mine") }}</h2>
      <ul class="space-y-3">
        <VideoCard v-for="video in listing.videos" :key="video.id" :title="video.title ?? video.url" :meta="videoMeta(video)">
          <YouTubeLink :url="video.url" />
          <button v-if="video.status === 'completed'" type="button" class="btn-primary" @click="openVideo(video.id, 1)">{{ t("web.learn.videos.open") }}</button>
          <!-- Left before Pick words was pressed: the same question again, instead of a card that waits for ever. -->
          <button v-else-if="video.status === 'pending'" type="button" class="btn-primary" @click="resume(video)">{{ t("web.learn.resume") }}</button>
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

    <section v-else-if="listing && listing.suggestions.length > 0" class="space-y-4">
      <h2 class="text-2xl font-semibold">{{ t("web.learn.videos.tryThese") }}</h2>
      <ul class="space-y-3">
        <VideoCard v-for="suggestion in listing.suggestions" :key="`${suggestion.lang}:${suggestion.index}`" :title="suggestion.title" :meta="`${languageName(suggestion.lang)} · ${suggestion.channel}`">
          <YouTubeLink :url="suggestion.url" />
          <button type="button" class="btn-primary" :disabled="busy" @click="submit({ suggestion })">{{ t("web.learn.videos.creators.choose") }}</button>
        </VideoCard>
      </ul>
    </section>

    <section v-if="listing && listing.creators.length > 0" class="space-y-4" aria-live="polite">
      <h2 class="text-2xl font-semibold">{{ t("web.learn.videos.creators.title") }}</h2>
      <template v-if="found === null && !searching">
        <p class="text-base text-ink-muted">{{ t("web.learn.videos.creators.intro") }}</p>
        <div v-if="listing.creators.length > 1">
          <label class="mb-1 block text-sm font-medium" for="video-creator-lang">{{ t("web.learn.videos.creators.chooseLang") }}</label>
          <AppSelect id="video-creator-lang" v-model="creatorLang" :options="listing.creators.map(({ lang }) => ({ value: lang, label: languageName(lang), lang }))" />
        </div>
        <section v-for="group in shownGroups" :key="group.group" class="space-y-3">
          <h3 class="flex items-center gap-2 text-xl font-semibold">
            <component :is="GROUP_ICONS[group.group]" class="size-5 text-ink-muted" aria-hidden="true" />{{ t(`web.learn.videos.creators.group.${group.group}`) }}
          </h3>
          <ul class="grid gap-3 sm:grid-cols-2">
            <li v-for="creator in group.creators" :key="creator.id">
              <button type="button" class="card flex min-h-16 w-full items-center text-left text-xl font-semibold state-layer" @click="search({ creator: creator.id })">
                {{ creator.name }}
              </button>
            </li>
          </ul>
        </section>
        <form class="flex flex-col gap-2 sm:flex-row" @submit.prevent="search({ q: freeQuery.trim() })">
          <label class="sr-only" for="video-free-query">{{ t("web.learn.videos.creators.searchLabel") }}</label>
          <input id="video-free-query" v-model="freeQuery" class="field" type="search" :placeholder="t('web.learn.videos.creators.searchLabel')" />
          <button type="submit" class="btn-secondary shrink-0" :disabled="freeQuery.trim() === ''">{{ t("web.learn.videos.creators.search") }}</button>
        </form>
      </template>

      <MonsterLoader v-if="searching" compact :label="t('web.learn.videos.creators.searching')" />
      <p v-if="searchErrorKey" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t(searchErrorKey) }}</p>

      <template v-if="found !== null && !searching">
        <p v-if="found.length === 0" class="card text-base">{{ t("web.learn.videos.creators.nothing") }}</p>
        <ul class="space-y-3">
          <VideoCard v-for="video in found" :key="video.videoId" :title="video.title" :meta="`${video.channel} · ${duration(video.durationSeconds)}`">
            <YouTubeLink :url="video.url" />
            <button type="button" class="btn-primary" :disabled="busy" @click="submit({ url: video.url })">{{ t("web.learn.videos.creators.choose") }}</button>
          </VideoCard>
        </ul>
        <div class="flex sm:justify-end">
          <button type="button" class="btn-secondary" @click="found = null">{{ t("web.learn.videos.creators.back") }}</button>
        </div>
      </template>
    </section>

  </section>
</template>

<script setup lang="ts">
import BackLink from "./BackLink.vue";
import { ChevronLeft, ChevronRight, Gamepad2, Loader2, Mic, Newspaper } from "lucide-vue-next";
import { type Component, computed, onBeforeUnmount, onMounted, ref } from "vue";
import { ApiError } from "../lib/api";
import { t } from "../lib/i18n";
import { practiceStep } from "../lib/practice-log";
import { type FoundVideo, learnApi, type VideoCreatorGroupId, type Video, type VideoPhrase, type VideoSuggestion } from "../lib/learn-api";
import { languageName } from "../lib/settings-store";
import AppSelect from "./AppSelect.vue";
import { needsPlan, showPlansFor } from "../lib/paid-features";
import PaidBadge from "./PaidBadge.vue";
import LimitNotice from "./LimitNotice.vue";
import MonsterLoader from "./MonsterLoader.vue";
import VideoCard from "./VideoCard.vue";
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
const shownGroups = computed(() => listing.value?.creators.find((entry) => entry.lang === creatorLang.value)?.groups ?? []);

const GROUP_ICONS: Record<VideoCreatorGroupId, Component> = { talk: Mic, streamers: Gamepad2, news: Newspaper };
const found = ref<FoundVideo[] | null>(null);
const searching = ref(false);
const searchErrorKey = ref<string | null>(null);
const gaveUp = ref(false);

function duration(seconds: number | null): string {
  if (!seconds) return "—";
  const pad = (value: number) => String(value).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds % 60)}` : `${minutes}:${pad(seconds % 60)}`;
}

function videoMeta(video: Video): string | null {
  if (video.status === "pending") return t("web.learn.status.pending");
  if (video.status === "processing") return t("web.learn.videos.status.processing");
  if (video.status === "failed") return t("web.learn.videos.status.failed");
  // oEmbed gives no duration, so a link that was pasted may have none to show.
  return video.durationSeconds ? duration(video.durationSeconds) : null;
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
  await refresh(page).catch(() => {
    errorKey.value = "web.common.error";
  });
}

function resume(video: Video): void {
  clearNotices();
  open.value = null;
  pending.value = { video, remaining: null, limit: null };
}

async function search(by: { creator: string } | { q: string }): Promise<void> {
  const lang = creatorLang.value;
  if (!lang) return;
  searchErrorKey.value = null;
  searching.value = true;
  try {
    found.value = (await learnApi.searchVideos(lang, by)).videos;
  } catch {
    searchErrorKey.value = "web.learn.videos.creators.failed";
  } finally {
    searching.value = false;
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
    else pending.value = outcome;
  } catch (err) {
    showError(err);
  } finally {
    busy.value = false;
  }
}

async function confirm(): Promise<void> {
  const video = pending.value?.video;
  if (!video) return;
  clearNotices();
  busy.value = true;
  try {
    await learnApi.confirmVideo(video.id);
    practiceStep("videos", "started");
    pending.value = null;
    url.value = "";
    processing.value = video.id;
    await refresh(1);
    watchProcessing();
  } catch (err) {
    showError(err);
  } finally {
    busy.value = false;
  }
}

async function cancel(): Promise<void> {
  const video = pending.value?.video;
  pending.value = null;
  if (video) await learnApi.cancelVideo(video.id).catch(() => undefined);
}

// The list is what is polled, so rows started on another visit or in the bot also turn done on their own.
const poll = pollLoop(
  async () => {
    await refresh();
    const watched = processing.value;
    const row = listing.value?.videos.find((video) => video.id === watched);
    if (watched !== null && row && row.status !== "processing") {
      processing.value = null;
      if (row.status === "completed") await openVideo(row.id, 1);
      else errorKey.value = "web.learn.videos.failed";
    }
    polling = listing.value?.videos.some((video) => video.status === "processing") ?? false;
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
    open.value = await learnApi.video(id, page);
    if (page === 1 && open.value.video.status === "completed") practiceStep("videos", "finished");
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
  refresh().catch(() => {
    errorKey.value = "web.common.error";
  });
});
onBeforeUnmount(() => poll.stop());
</script>
