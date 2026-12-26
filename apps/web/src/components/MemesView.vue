<template>
  <section class="space-y-4">
    <BackLink href="/learn/" :label="t('web.nav.learn')" />
    <h1 class="page-title">{{ t("web.learn.hub.memes.title") }}</h1>

    <div v-if="settings && !english" class="card space-y-4">
      <p class="text-base">{{ t("web.run.onlyEnglish") }}</p>
      <a href="/settings/" class="btn-primary w-full sm:w-auto">{{ t("web.nav.settings") }}</a>
    </div>
    <div v-else-if="dealFailed" role="alert" class="card space-y-4">
      <p class="text-base">{{ t("web.common.error") }}</p>
      <button type="button" class="btn-primary" @click="again">{{ t("web.common.retry") }}</button>
    </div>

    <article v-else-if="meme" class="card space-y-5">
      <StepProgress :current="index + 1" :total="round.length" />
      <!-- On a wide or a low screen the text stands beside the meme: it is described while it is looked at. -->
      <div class="meme-grid">
        <MemePicture :key="meme.id" :meme="meme" />
        <div class="min-w-0 space-y-4">
          <h2 ref="heading" tabindex="-1" class="scroll-mt-20 text-xl font-semibold outline-none [overflow-wrap:anywhere]">{{ t("web.memes.task") }}</h2>

          <div v-if="review || meaning" ref="reply" class="scroll-mt-20 space-y-4 md:scroll-mt-6">
            <TalkTranscript v-if="review" lang="en" :lines="[toldLine]" :show-mistakes="false" />
            <div class="flex items-start gap-3">
              <MonsterFigure class="size-14 shrink-0 max-sm:hidden" face="happy" />
              <div role="status" class="min-w-0 flex-1 space-y-4 rounded-2xl bg-surface-muted px-4 py-3 sm:rounded-tl-md">
                <template v-if="review">
                  <p class="text-base [overflow-wrap:anywhere]">{{ review.comment }}</p>
                  <div v-if="review.fixes.length > 0" class="space-y-2">
                    <h3 class="text-sm text-ink-muted">{{ t("web.memes.better") }}</h3>
                    <ul class="space-y-2">
                      <li v-for="fix in review.fixes" :key="fix.said" class="text-base [overflow-wrap:anywhere]">
                        <span lang="en"><s>{{ fix.said }}</s> → <b>{{ fix.better }}</b></span>
                        <span class="block text-sm">{{ fix.why }}</span>
                      </li>
                    </ul>
                  </div>
                  <div class="space-y-1">
                    <h3 class="text-sm text-ink-muted">{{ t("web.memes.natural") }}</h3>
                    <p lang="en" class="text-base [overflow-wrap:anywhere]">{{ review.natural }}</p>
                  </div>
                  <div v-if="review.words.length > 0">
                    <h3 class="text-sm text-ink-muted">{{ t("web.explain.helpers") }}</h3>
                    <ul class="mt-1 space-y-2">
                      <SuggestedWord v-for="word in review.words" :key="word.text" v-bind="suggested(word.text)" @save="save(word.text)">{{ word.meaning }}</SuggestedWord>
                    </ul>
                  </div>
                </template>
                <template v-else-if="meaning">
                  <p v-if="meaning.says" class="text-base font-semibold [overflow-wrap:anywhere]">{{ meaning.says }}</p>
                  <p class="text-base [overflow-wrap:anywhere]">{{ meaning.joke }}</p>
                </template>
              </div>
            </div>
            <div class="page-action">
              <button ref="nextButton" type="button" class="btn-primary w-full sm:w-auto" @click="goOn">{{ t("web.memes.next") }}</button>
            </div>
          </div>

          <template v-else>
            <ComposerCard
              id="meme-input"
              :key="index"
              v-model="text"
              :label="t('web.memes.placeholder')"
              :placeholder="t('web.memes.placeholder')"
              :submit-label="t('web.explain.send')"
              :max-length="MAX_MEME_DESCRIPTION_LENGTH"
              :busy="busy"
              @submit="send"
            >
              <template #notice>
                <p v-if="busy" role="status" class="text-base text-ink-muted">{{ t("web.explain.thinking") }}</p>
                <LimitNotice v-else-if="limit" :reset-at="limit.resetAt" />
                <p v-else-if="failed" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
                <p v-else-if="answer?.status === 'other_language'" role="status" class="rounded-2xl bg-surface-muted px-4 py-3 text-base">{{ t("web.explain.otherLanguage", { language: languageName("en") }) }}</p>
              </template>
            </ComposerCard>
            <button type="button" class="btn-secondary max-w-full whitespace-normal text-center" :disabled="busy" @click="tellMeaning"><Lightbulb class="size-4 shrink-0" aria-hidden="true" />{{ t("web.memes.meaning") }}</button>
          </template>
        </div>
      </div>
    </article>

    <div v-else-if="round.length > 0" class="card space-y-5">
      <div class="flex items-center gap-4">
        <MonsterFigure class="h-20 shrink-0" face="happy" />
        <h2 ref="heading" tabindex="-1" class="min-w-0 text-2xl font-semibold outline-none">{{ t("web.memes.done") }}</h2>
      </div>
      <div v-if="words.length > 0" class="space-y-2">
        <h3 class="text-xl font-semibold">{{ t("web.memes.words") }}</h3>
        <ul class="space-y-2">
          <SuggestedWord v-for="word in words" :key="word.text" v-bind="suggested(word.text)" @save="save(word.text)">{{ word.meaning }}</SuggestedWord>
        </ul>
      </div>
      <div class="page-action">
        <button type="button" class="btn-primary w-full sm:w-auto" @click="again">{{ t("web.memes.again") }}</button>
      </div>
    </div>

    <div v-else class="card"><MonsterLoader :label="t('web.common.loading')" /></div>
  </section>
</template>

<script setup lang="ts">
import { MAX_MEME_DESCRIPTION_LENGTH } from "@polyglot/core/meme-talk";
import { Lightbulb } from "lucide-vue-next";
import { computed, nextTick, useTemplateRef, watch } from "vue";
import { t } from "../lib/i18n";
import { learnApi } from "../lib/learn-api";
import { practiceStep } from "../lib/practice-log";
import { languageName, settings } from "../lib/settings-store";
import type { TalkLine } from "../lib/talk-transcript";
import { useMemeTalk } from "../lib/use-meme-talk";
import { useSaves } from "../lib/use-saves";
import BackLink from "./BackLink.vue";
import ComposerCard from "./ComposerCard.vue";
import LimitNotice from "./LimitNotice.vue";
import MemePicture from "./MemePicture.vue";
import MonsterFigure from "./MonsterFigure.vue";
import MonsterLoader from "./MonsterLoader.vue";
import StepProgress from "./StepProgress.vue";
import SuggestedWord from "./SuggestedWord.vue";
import TalkTranscript from "./TalkTranscript.vue";

const { answer, busy, deal, dealFailed, explain, failed, index, limit, meaning, meme, next, review, round, tell, text, told, words } = useMemeTalk();
const heading = useTemplateRef<HTMLElement>("heading");
const reply = useTemplateRef<HTMLElement>("reply");
const nextButton = useTemplateRef<HTMLElement>("nextButton");

const english = computed(() => settings.value?.learningLangs.includes("en") ?? false);
const toldLine = computed<TalkLine>(() => ({ turnId: 0, role: "user", text: told.value, mistakes: [] }));

const saves = useSaves({ atOnce: true });
function suggested(word: string) {
  return { word, lang: "en", saved: saves.saved.value.has(word), saving: false, failed: saves.failed.value === word, limit: saves.limit.value };
}
function save(word: string): void {
  void saves.save(word, async () => {
    await learnApi.saveMemeWord(word);
    practiceStep("memes", "saved");
  });
}

async function send(): Promise<void> {
  await tell();
  await nextTick();
  if (!review.value) return;
  nextButton.value?.focus({ preventScroll: true });
  // On a phone the picture fills the screen: without this the answer lands below what is seen.
  reply.value?.scrollIntoView({ block: "start" });
}

async function tellMeaning(): Promise<void> {
  explain();
  await nextTick();
  nextButton.value?.focus({ preventScroll: true });
  reply.value?.scrollIntoView({ block: "nearest" });
}

async function goOn(): Promise<void> {
  next();
  await toTop();
}

async function again(): Promise<void> {
  await deal();
  await toTop();
}

async function toTop(): Promise<void> {
  await nextTick();
  heading.value?.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}

// The learner's languages come with the account; a round is dealt only to whoever learns English.
watch(
  english,
  (learns) => {
    if (learns && round.value.length === 0) void deal();
  },
  { immediate: true },
);
</script>

<style scoped>
.meme-grid {
  display: grid;
  gap: 1.25rem;
  align-items: start;
}
@media (min-width: 1024px), (orientation: landscape) and (min-width: 640px) {
  .meme-grid {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }
}
</style>
