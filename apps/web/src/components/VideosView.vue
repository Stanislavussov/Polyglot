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
        {{ t("web.learn.videos.add") }}<PaidBadge v-if="needsPlan()" class="!text-primary-fg" />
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
        <PhraseCard v-for="phrase in open.phrases" :key="phrase.id" :phrase="phrase" :lang="open.video.language" @save="savePhrase(phrase.id)">
          <template v-if="phrase.timestampSeconds !== null" #context><VideoMoment :url="open.video.url" :seconds="phrase.timestampSeconds" /></template>
        </PhraseCard>
      </ul>
      <div v-if="open.phrases.length > 0" class="flex flex-wrap items-center gap-2">
        <button type="button" class="btn-secondary" :disabled="open.phrases.every((p) => p.saved)" @click="saveAll">{{ t("web.learn.videos.saveAll") }}</button>
        <template v-if="open.totalPages > 1">
          <button type="button" class="btn-secondary min-w-11 px-0" :disabled="open.page <= 1" :aria-label="t('web.dictionary.previous')" @click="turn(open.video.id, open.page - 1)">
            <ChevronLeft class="size-4" aria-hidden="true" />
          </button>
          <span class="text-sm">{{ t("web.learn.videos.page", { page: open.page, total: open.totalPages }) }}</span>
          <button type="button" class="btn-secondary min-w-11 px-0" :disabled="open.page >= open.totalPages" :aria-label="t('web.dictionary.next')" @click="turn(open.video.id, open.page + 1)">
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
        <ToggleChip v-for="name in sections" :key="name" class="!px-3" :pressed="section === name" @click="chooseSection(name)">{{ t(`web.learn.videos.section.${name}`) }}</ToggleChip>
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
        <MonsterLoader v-if="fresh.choosing" compact :label="t('web.learn.videos.creators.searching')" />
        <p v-else-if="fresh.shown.length === 0" class="card text-base">{{ t("web.learn.videos.creators.nothing") }}</p>
        <ul v-else class="space-y-3">
          <FoundVideoCard v-for="video in fresh.shown" :key="video.videoId" :video="video" :title-lang="creatorLang ?? ''" :busy="busy" @choose="submit({ url: video.url })" />
        </ul>
        <button v-if="!fresh.choosing && fresh.folded" type="button" class="btn-secondary" @click="showMore('fresh', FRESH_SHOWN, $event)">{{ t("web.translate.showMore") }}</button>
      </section>

      <section v-if="section === 'creators' && listing" class="space-y-4">
        <h2 class="text-2xl font-semibold">{{ t("web.learn.videos.creators.title") }}</h2>
        <p class="text-base text-ink-muted">{{ t("web.learn.videos.creators.intro") }}</p>
        <section v-for="group in groups" :key="group.group" class="space-y-3">
          <h3 class="flex items-center gap-2 text-xl font-semibold">
            <component :is="GROUP_ICONS[group.group]" class="size-5 text-ink-muted" aria-hidden="true" />{{ t(`web.learn.videos.creators.group.${group.group}`) }}
          </h3>
          <p v-if="group.group === 'recommended'" class="text-base text-ink-muted">{{ t("web.learn.videos.recommend.intro") }}</p>
          <ul v-if="group.creators.length > 0" class="grid gap-3 sm:grid-cols-2">
            <li v-for="creator in group.creators" :key="creator.id" class="card flex items-center gap-1 !py-2 !pl-2 !pr-2">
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
            v-if="group.folded"
            type="button"
            class="btn-secondary"
            :aria-label="`${t('web.translate.showMore')}: ${t(`web.learn.videos.creators.group.${group.group}`)}`"
            @click="showMore(group.group, CREATORS_SHOWN, $event)"
          >{{ t("web.translate.showMore") }}</button>
          <RecommendChannel v-if="group.group === 'recommended' && creatorLang" :lang="creatorLang" @recommended="showRecommended" />
        </section>
        <form class="flex flex-col gap-2 sm:flex-row" @submit.prevent="search({ q: query.trim() }, query.trim())">
          <label class="sr-only" for="video-free-query">{{ t("web.learn.videos.creators.searchLabel") }}</label>
          <input id="video-free-query" v-model="query" class="field" type="search" :placeholder="t('web.learn.videos.creators.searchLabel')" />
          <button type="submit" class="btn-secondary shrink-0" :disabled="query.trim() === ''">{{ t("web.learn.videos.creators.search") }}</button>
        </form>
      </section>
    </template>
  </section>
</template>

<script setup lang="ts">
import { ChevronLeft, ChevronRight, Clapperboard, CookingPot, FlaskConical, Gamepad2, Languages, Mic, Star } from "lucide-vue-next";
import { type Component, computed, nextTick, onBeforeUnmount, onMounted, useTemplateRef, watch } from "vue";
import {
  CREATORS_SHOWN,
  createVideos,
  creatorGroups,
  FRESH_SHOWN,
  freshVideos,
  type VideoShelf,
  videoScreen,
  videoSection,
  videoSections,
} from "../client/videos";
import { openAddress } from "../dom/came-from";
import type { Video, VideoCreatorGroupId } from "../lib/learn-types";
import { client } from "../vue/client";
import { t } from "../vue/i18n";
import { scrollToBlock } from "../vue/scroll-to-block";
import { languageName } from "../vue/settings";
import { fieldsOf, useScreen } from "../vue/use-screen";
import AppSelect from "./AppSelect.vue";
import BackLink from "./BackLink.vue";
import ChannelAvatar from "./ChannelAvatar.vue";
import ExtractingPhrases from "./ExtractingPhrases.vue";
import FoundVideoCard from "./FoundVideoCard.vue";
import LikeButton from "./LikeButton.vue";
import LimitNotice from "./LimitNotice.vue";
import MonsterLoader from "./MonsterLoader.vue";
import PaidBadge from "./PaidBadge.vue";
import PhraseCard from "./PhraseCard.vue";
import PhraseSkeletons from "./PhraseSkeletons.vue";
import RecommendChannel from "./RecommendChannel.vue";
import RecommendedMark from "./RecommendedMark.vue";
import ToggleChip from "./ToggleChip.vue";
import VideoCard from "./VideoCard.vue";
import VideoMoment from "./VideoMoment.vue";
import YouTubeLink from "./YouTubeLink.vue";

const GROUP_ICONS: Record<VideoCreatorGroupId, Component> = {
  recommended: Star,
  life: CookingPot,
  talk: Mic,
  knowledge: FlaskConical,
  leisure: Clapperboard,
  languages: Languages,
  streamers: Gamepad2,
};

const { isLiked } = client.likes;
const videos = useScreen(createVideos);
const { busy, errorKey, found, gaveUp, limit, listing, open, pending, searchErrorKey, searchedFor, searching, trail } = fieldsOf(videos);
const { chooseSection, confirm, needsPlan, openVideo, saveAll, savePhrase, search, showRecommended, submit } = videos;
const url = computed({ get: () => videos.get().url, set: videos.write });
const query = computed({ get: () => videos.get().query, set: videos.ask });
const creatorLang = computed({ get: () => videos.get().creatorLang, set: videos.chooseLang });
const screen = computed(() => videoScreen(videos.get()));
const sections = computed(() => videoSections(videos.get()));
const section = computed(() => videoSection(videos.get()));
const groups = computed(() => creatorGroups(videos.get()));
const fresh = computed(() => freshVideos(videos.get()));
const backLabel = computed(() => (trail.value.at(-2) === "found" ? searchedFor.value : t("web.learn.videos")));
const mineBlock = useTemplateRef<HTMLElement>("mineBlock");
const phrasesBlock = useTemplateRef<HTMLElement>("phrasesBlock");
const heading = useTemplateRef<HTMLElement>("heading");

function videoMeta(video: Video): string | null {
  if (video.status === "processing") return t("web.learn.videos.status.processing");
  return languageName(video.language);
}

/** The button goes away, so the focus moves on to the first item it brought. */
async function showMore(what: VideoShelf, shown: number, event: MouseEvent): Promise<void> {
  const list = (event.currentTarget as HTMLElement).previousElementSibling;
  videos.unfold(what);
  await nextTick();
  list?.children[shown]?.querySelector<HTMLElement>("a, button")?.focus();
}
async function showPage(page: number): Promise<void> {
  if (await videos.showPage(page)) await scrollToBlock(() => mineBlock.value);
}
async function turn(id: number, page: number): Promise<void> {
  if (await openVideo(id, page)) await scrollToBlock(() => phrasesBlock.value);
}

/** How far down the page stood under each screen of the trail. */
const heights: number[] = [];

async function shown(top: number): Promise<void> {
  await nextTick();
  heading.value?.focus({ preventScroll: true });
  window.scrollTo({ top, behavior: "instant" });
}
const goBack = (): void => window.history.back();
function onPopState(): void {
  const height = heights.pop();
  if (height === undefined) return;
  videos.back();
  void shown(height);
}
// Every screen of the trail is a step of the browser's history; one that turns into another keeps its step.
watch([() => trail.value.length, screen], ([steps], [before]) => {
  if (steps < before) return;
  if (steps > before) {
    openAddress(window.location.href);
    heights.push(window.scrollY);
  }
  void shown(0);
});

onMounted(() => {
  window.addEventListener("popstate", onPopState);
  // The browser would scroll after `shown` does, to where the home screen stood when it was left.
  window.history.scrollRestoration = "manual";
  void videos.start();
});
onBeforeUnmount(() => {
  window.removeEventListener("popstate", onPopState);
  window.history.scrollRestoration = "auto";
});
</script>
