<template>
  <section class="flex flex-1 flex-col gap-4">
    <BackLink href="/dictionary/" :label="t('web.ask.back')" @click="back" />

    <p v-if="failed" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
    <div v-else-if="!entry" class="card"><MonsterLoader :label="t('web.common.loading')" /></div>

    <template v-else>
      <!-- The same card the dictionary shows, so the learner knows which word this is about. -->
      <WordCard padding="md">
        <LangBadge :code="entry.sourceLang" />
        <WordHeadline class="pt-2" as="h1" :size="headlineSizeFor(entry.original)" :text="entry.original" :emoji="entry.emoji" />
        <template #body>
          <hr class="border-line" />
          <TranslationLines :lines="entry.translations" />
          <WordEtymology :explore="explore" />
          <WordExplorePanel :explore="explore" :notices="false" />
        </template>
      </WordCard>

      <p v-if="thread.length === 0" class="text-base text-ink-muted">{{ t("web.ask.mentorIntro") }}</p>
      <MentorTurns v-if="thread.length > 0 || asking" :turns="thread" :busy="asking" />

      <!-- A chat: the conversation above, the box at the foot of the screen, the one-tap starters right over it. -->
      <div ref="box" class="mt-auto space-y-3">
        <div v-if="thread.length === 0" class="flex flex-wrap gap-2">
          <button v-for="key in STARTERS" :key="key" type="button" class="btn-secondary" :disabled="busy !== null" @click="send(t(key))">{{ t(key) }}</button>
        </div>
        <ComposerCard
          id="ask-question"
          v-model="question"
          :placeholder="t('web.explore.questionPlaceholder')"
          :submit-label="t('web.ask.send')"
          :max-length="2000"
          :busy="busy !== null"
          @submit="send(question)"
        >
          <template #notice>
            <ExploreNotice v-if="noticeAt === 'panel'" :notice="notice" />
          </template>
        </ComposerCard>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import BackLink from "./BackLink.vue";
import { computed, nextTick, onMounted, ref } from "vue";
import { api } from "../lib/api";
import { t } from "../lib/i18n";
import type { EntryDetail } from "../lib/types";
import { useWordExplore } from "../lib/use-word-explore";
import { headlineSizeFor } from "../lib/word-card";
import ComposerCard from "./ComposerCard.vue";
import ExploreNotice from "./ExploreNotice.vue";
import LangBadge from "./LangBadge.vue";
import MentorTurns from "./MentorTurns.vue";
import MonsterLoader from "./MonsterLoader.vue";
import TranslationLines from "./word/TranslationLines.vue";
import WordCard from "./word/WordCard.vue";
import WordEtymology from "./WordEtymology.vue";
import WordExplorePanel from "./WordExplorePanel.vue";
import WordHeadline from "./word/WordHeadline.vue";

// Straight from the list: going back keeps its search, filters and page, which a fresh /dictionary/ dropped.
function back(event: MouseEvent): void {
  const from = document.referrer ? new URL(document.referrer) : null;
  if (from?.origin !== window.location.origin || from.pathname !== "/dictionary/") return;
  event.preventDefault();
  window.history.back();
}

// One tap starts a useful conversation; typing is optional.
const STARTERS = ["web.ask.starterExplain", "web.ask.starterUsage", "web.ask.starterExamples"];

const params = new URLSearchParams(window.location.search);
const entryId = Number(params.get("id"));
const entry = ref<EntryDetail | null>(null);
const failed = ref(false);
const box = ref<HTMLElement | null>(null);

// The same composition every card uses, laid out as a chat: the thread above, the box at the foot of the screen.
const explore = useWordExplore(() => (entry.value ? { kind: "entry", entry: entry.value } : null));
const { busy, thread, question, notice, noticeAt } = explore;
const asking = computed(() => busy.value === "mentor");

async function send(text: string): Promise<void> {
  if (!(await explore.ask(text))) return;
  await nextTick();
  box.value?.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

onMounted(async () => {
  if (!Number.isInteger(entryId) || entryId <= 0) {
    failed.value = true;
    return;
  }
  try {
    entry.value = await api.entry(entryId);
  } catch {
    failed.value = true;
  }
});
</script>
