<template>
  <section class="space-y-4">
    <BackLink href="/learn/" :label="t('web.nav.learn')" />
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
    <p v-else-if="errorKey" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t(errorKey) }}</p>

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

    <section v-if="open" class="space-y-4" aria-live="polite">
      <h2 class="text-2xl font-semibold [overflow-wrap:anywhere]">
        <a :href="open.article.url" target="_blank" rel="noopener noreferrer" class="hover:underline">{{ open.article.title }}</a>
      </h2>
      <p v-if="open.phrases.length === 0" class="card text-base">{{ t("web.learn.articles.noPhrases") }}</p>
      <ul v-else ref="phrasesBlock" class="scroll-mt-20 space-y-3 md:scroll-mt-6">
        <PhraseCard v-for="phrase in open.phrases" :key="phrase.id" :phrase="phrase" :lang="open.article.language" @save="savePhrase(phrase.id)" />
      </ul>
      <div class="flex flex-wrap items-center gap-2">
        <button type="button" class="btn-secondary" :disabled="open.phrases.every((p) => p.saved)" @click="saveAll">
          {{ t("web.learn.videos.saveAll") }}
        </button>
        <template v-if="open.totalPages > 1">
          <button type="button" class="btn-secondary min-w-11 px-0" :disabled="open.page <= 1" :aria-label="t('web.dictionary.previous')" @click="turn(open.article.id, open.page - 1)">
            <ChevronLeft class="size-4" aria-hidden="true" />
          </button>
          <span class="text-sm">{{ t("web.learn.videos.page", { page: open.page, total: open.totalPages }) }}</span>
          <button type="button" class="btn-secondary min-w-11 px-0" :disabled="open.page >= open.totalPages" :aria-label="t('web.dictionary.next')" @click="turn(open.article.id, open.page + 1)">
            <ChevronRight class="size-4" aria-hidden="true" />
          </button>
        </template>
      </div>
    </section>

    <section ref="mineBlock" class="scroll-mt-20 space-y-2 md:scroll-mt-6">
      <h2 class="text-sm font-semibold text-ink-muted">{{ t("web.learn.articles.mine") }}</h2>
      <p v-if="listing && listing.articles.length === 0" class="text-base">{{ t("web.learn.articles.none") }}</p>
      <ul v-if="listing" class="space-y-1">
        <LibraryRow
          v-for="article in listing.articles"
          :key="article.id"
          :status="article.status"
          :title="article.title"
          :meta="article.siteName"
          @open="openArticle(article.id, 1)"
          @resume="resume(article)"
        />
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
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-vue-next";
import { computed, onMounted, useTemplateRef } from "vue";
import { createArticles } from "../client/articles";
import { t } from "../vue/i18n";
import { scrollToBlock } from "../vue/scroll-to-block";
import { fieldsOf, useScreen } from "../vue/use-screen";
import BackLink from "./BackLink.vue";
import LibraryRow from "./LibraryRow.vue";
import LimitNotice from "./LimitNotice.vue";
import PhraseCard from "./PhraseCard.vue";

const articles = useScreen(createArticles);
const { busy, errorKey, gaveUp, limit, listing, open, pending, processing } = fieldsOf(articles);
const { cancel, confirm, openArticle, resume, saveAll, savePhrase, submit } = articles;
const url = computed({ get: () => articles.get().url, set: articles.write });
const mineBlock = useTemplateRef<HTMLElement>("mineBlock");
const phrasesBlock = useTemplateRef<HTMLElement>("phrasesBlock");

async function showPage(page: number): Promise<void> {
  if (await articles.showPage(page)) await scrollToBlock(() => mineBlock.value);
}
async function turn(id: number, page: number): Promise<void> {
  if (await openArticle(id, page)) await scrollToBlock(() => phrasesBlock.value);
}

onMounted(articles.start);
</script>
