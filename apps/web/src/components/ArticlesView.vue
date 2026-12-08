<template>
  <section class="space-y-5">
    <a href="/learn/" class="-mb-2 flex w-fit min-h-11 items-center text-sm text-ink-muted hover:underline">{{ t("web.learn.back") }}</a>
    <h1 class="page-title">{{ t("web.learn.articles") }}</h1>
    <p class="text-base text-ink-muted">{{ t("web.learn.articles.hint") }}</p>

    <form class="flex flex-col gap-2 sm:flex-row" @submit.prevent="submit">
      <label class="sr-only" for="article-url">{{ t("web.learn.articles.urlLabel") }}</label>
      <input
        id="article-url"
        v-model="url"
        class="field"
        type="url"
        inputmode="url"
        autocomplete="off"
        :placeholder="t('web.learn.articles.urlLabel')"
      />
      <button type="submit" class="btn-primary shrink-0" :disabled="busy || url.trim() === ''">
        <Loader2 v-if="busy && !pending" class="size-4 animate-spin" aria-hidden="true" />
        {{ t("web.learn.articles.read") }}
      </button>
    </form>

    <LimitNotice v-if="limit" :reason="limit.reason" :reset-at="limit.resetAt" />
    <p v-else-if="errorKey" role="alert" class="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t(errorKey) }}</p>

    <article v-if="pending" class="card space-y-3">
      <h2 class="text-xl font-semibold">{{ pending.article.title }}</h2>
      <p class="text-sm text-ink-muted">
        <template v-if="pending.article.siteName">{{ pending.article.siteName }} · </template>
        {{ t("web.learn.articles.words", { count: pending.article.wordCount }) }}
      </p>
      <p v-if="pending.excerpt" class="text-base text-ink-muted">{{ pending.excerpt }}</p>
      <p v-if="pending.article.truncated" class="text-sm text-ink-muted">{{ t("web.learn.articles.truncated") }}</p>
      <div class="flex gap-2">
        <button type="button" class="btn-primary" :disabled="busy" @click="confirm">{{ t("web.learn.articles.extract") }}</button>
        <button type="button" class="btn-secondary" :disabled="busy" @click="cancel">{{ t("web.learn.videos.cancel") }}</button>
      </div>
    </article>

    <p v-if="processing" class="card flex items-center gap-2 text-sm" role="status">
      <Loader2 class="size-4 animate-spin" aria-hidden="true" />{{ t("web.learn.articles.processing") }}
    </p>
    <p v-else-if="gaveUp" class="card text-sm" role="status">{{ t("web.learn.stillWorking") }}</p>

    <article v-if="open" class="card space-y-3" aria-live="polite">
      <h2 class="text-xl font-semibold">
        <a :href="open.article.url" target="_blank" rel="noopener noreferrer" class="hover:underline">{{ open.article.title }}</a>
      </h2>
      <p v-if="open.phrases.length === 0" class="text-base">{{ t("web.learn.articles.noPhrases") }}</p>
      <ul class="space-y-2">
        <li v-for="phrase in open.phrases" :key="phrase.id" class="flex items-start justify-between gap-3 rounded-xl bg-surface-muted px-4 py-3">
          <div class="min-w-0 space-y-1">
            <p class="text-base font-semibold">
              {{ phrase.emoji }} {{ phrase.phrase }}
              <span v-if="phrase.nativeTranslation" class="font-normal">— {{ phrase.nativeTranslation }}</span>
            </p>
            <p v-if="phrase.context" class="text-sm italic text-ink-muted">{{ phrase.context }}</p>
          </div>
          <button type="button" class="btn-secondary shrink-0" :disabled="phrase.saved" @click="savePhrase(phrase)">
            {{ phrase.saved ? t("web.common.saved") : t("web.common.save") }}
          </button>
        </li>
      </ul>
      <div class="flex flex-wrap items-center gap-2">
        <button type="button" class="btn-secondary" :disabled="open.phrases.every((p) => p.saved)" @click="saveAll">
          {{ t("web.learn.videos.saveAll") }}
        </button>
        <template v-if="open.totalPages > 1">
          <button type="button" class="btn-secondary min-w-11 px-0" :disabled="open.page <= 1" :aria-label="t('web.dictionary.previous')" @click="openArticle(open.article.id, open.page - 1)">
            <ChevronLeft class="size-4" aria-hidden="true" />
          </button>
          <span class="text-sm">{{ t("web.learn.videos.page", { page: open.page, total: open.totalPages }) }}</span>
          <button type="button" class="btn-secondary min-w-11 px-0" :disabled="open.page >= open.totalPages" :aria-label="t('web.dictionary.next')" @click="openArticle(open.article.id, open.page + 1)">
            <ChevronRight class="size-4" aria-hidden="true" />
          </button>
        </template>
      </div>
    </article>

    <section class="space-y-2">
      <h2 class="text-sm font-semibold text-ink-muted">{{ t("web.learn.articles.mine") }}</h2>
      <p v-if="listing && listing.articles.length === 0" class="text-base">{{ t("web.learn.articles.none") }}</p>
      <ul v-if="listing" class="space-y-1">
        <li
          v-for="article in listing.articles"
          :key="article.id"
          class="flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm hover:bg-surface-muted"
        >
          <span class="flex min-w-0 items-center gap-2">
            <Check v-if="article.status === 'completed'" class="size-4 shrink-0 text-primary" aria-hidden="true" />
            <X v-else-if="article.status === 'failed'" class="size-4 shrink-0 text-danger" aria-hidden="true" />
            <Loader2 v-else-if="article.status === 'processing'" class="size-4 shrink-0 animate-spin" aria-hidden="true" />
            <Pause v-else class="size-4 shrink-0 text-ink-muted" aria-hidden="true" />
            <span class="truncate">{{ article.title }}</span>
            <span v-if="article.status !== 'completed'" class="shrink-0 text-ink-muted">· {{ t(`web.learn.status.${article.status}`) }}</span>
            <span v-else-if="article.siteName" class="hidden shrink-0 text-ink-muted sm:inline">· {{ article.siteName }}</span>
          </span>
          <button v-if="article.status === 'completed'" type="button" class="btn-secondary shrink-0" @click="openArticle(article.id, 1)">
            {{ t("web.learn.videos.open") }}
          </button>
          <!-- Left before Pick words was pressed: the same question again, instead of a row that waits for ever. -->
          <button v-else-if="article.status === 'pending'" type="button" class="btn-secondary shrink-0" @click="resume(article)">
            {{ t("web.learn.resume") }}
          </button>
        </li>
      </ul>
      <nav v-if="listing && listing.totalPages > 1" class="flex items-center justify-between gap-3 pt-2">
        <button type="button" class="btn-secondary min-w-11 px-0" :disabled="listing.page <= 1" :aria-label="t('web.dictionary.previous')" @click="showPage(listing.page - 1)">
          <ChevronLeft class="size-4" aria-hidden="true" />
        </button>
        <span class="text-sm text-ink-muted">{{ t("web.learn.videos.page", { page: listing.page, total: listing.totalPages }) }}</span>
        <button type="button" class="btn-secondary min-w-11 px-0" :disabled="listing.page >= listing.totalPages" :aria-label="t('web.dictionary.next')" @click="showPage(listing.page + 1)">
          <ChevronRight class="size-4" aria-hidden="true" />
        </button>
      </nav>
    </section>
  </section>
</template>

<script setup lang="ts">
import { Check, ChevronLeft, ChevronRight, Loader2, Pause, X } from "lucide-vue-next";
import { onBeforeUnmount, onMounted, ref } from "vue";
import { ApiError } from "../lib/api";
import { t } from "../lib/i18n";
import { type Article, type ArticlePhrase, learnApi } from "../lib/learn-api";
import { pollLoop } from "../lib/poll-loop";
import LimitNotice from "./LimitNotice.vue";

const POLL_MS = 3000;
// About ten minutes: past that the job is stuck or slow, and the page stops asking until the next visit.
const MAX_POLLS = 200;

type Listing = Awaited<ReturnType<typeof learnApi.articles>>;
type Opened = Awaited<ReturnType<typeof learnApi.article>>;

const url = ref("");
const busy = ref(false);
const listing = ref<Listing | null>(null);
const pending = ref<{ article: Article; excerpt: string } | null>(null);
const processing = ref<number | null>(null);
const open = ref<Opened | null>(null);
const limit = ref<{ reason?: "plan" | "daily_ceiling"; resetAt?: string } | null>(null);
const errorKey = ref<string | null>(null);
const gaveUp = ref(false);

const ERRORS: Record<string, string> = {
  already_processing: "web.learn.articles.busy",
  invalid_url: "web.learn.articles.invalidUrl",
  blocked_host: "web.learn.articles.invalidUrl",
  fetch_failed: "web.learn.articles.fetchError",
  not_html: "web.learn.articles.notArticle",
  too_large: "web.learn.articles.notArticle",
  not_an_article: "web.learn.articles.notArticle",
};

function clearNotices(): void {
  limit.value = null;
  errorKey.value = null;
}

function showError(err: unknown): void {
  if (err instanceof ApiError && err.code === "limit") {
    limit.value = { reason: err.body.reason as "plan" | "daily_ceiling", resetAt: err.body.resetAt };
    return;
  }
  errorKey.value = (err instanceof ApiError && err.code && ERRORS[err.code]) || "web.common.error";
}

async function refresh(page = listing.value?.page ?? 1): Promise<void> {
  listing.value = await learnApi.articles(page);
  if (listing.value.articles.some((article) => article.status === "processing")) watchProcessing();
}

async function showPage(page: number): Promise<void> {
  await refresh(page).catch(() => {
    errorKey.value = "web.common.error";
  });
}

function resume(article: Article): void {
  clearNotices();
  open.value = null;
  pending.value = { article, excerpt: "" };
}

async function submit(): Promise<void> {
  clearNotices();
  open.value = null;
  busy.value = true;
  try {
    const outcome = await learnApi.submitArticle(url.value.trim());
    if (outcome.status === "existing") {
      url.value = "";
      await openArticle(outcome.article.id, 1);
    } else {
      pending.value = outcome;
    }
  } catch (err) {
    showError(err);
  } finally {
    busy.value = false;
  }
}

async function confirm(): Promise<void> {
  const article = pending.value?.article;
  if (!article) return;
  clearNotices();
  busy.value = true;
  try {
    await learnApi.confirmArticle(article.id);
    pending.value = null;
    url.value = "";
    processing.value = article.id;
    await refresh(1);
    watchProcessing();
  } catch (err) {
    showError(err);
  } finally {
    busy.value = false;
  }
}

async function cancel(): Promise<void> {
  const article = pending.value?.article;
  pending.value = null;
  if (article) await learnApi.cancelArticle(article.id).catch(() => undefined);
}

// The list is what is polled, so rows started on another visit or in the bot also turn done on their own.
const poll = pollLoop(
  async () => {
    await refresh();
    const watched = processing.value;
    const row = listing.value?.articles.find((article) => article.id === watched);
    if (watched !== null && row && row.status !== "processing") {
      processing.value = null;
      if (row.status === "completed") await openArticle(row.id, 1);
      else errorKey.value = "web.learn.articles.failed";
    }
    polling = listing.value?.articles.some((article) => article.status === "processing") ?? false;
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

async function openArticle(id: number, page: number): Promise<void> {
  clearNotices();
  try {
    open.value = await learnApi.article(id, page);
  } catch (err) {
    showError(err);
  }
}

async function savePhrase(phrase: ArticlePhrase): Promise<void> {
  try {
    await learnApi.saveArticlePhrase(phrase.id);
    phrase.saved = true;
  } catch (err) {
    showError(err);
  }
}

async function saveAll(): Promise<void> {
  const current = open.value;
  if (!current) return;
  try {
    await learnApi.saveAllArticlePhrases(current.article.id);
    for (const phrase of current.phrases) phrase.saved = true;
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
