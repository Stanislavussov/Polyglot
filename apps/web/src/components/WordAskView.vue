<template>
  <section class="flex flex-1 flex-col gap-4">
    <BackLink href="/dictionary/" :label="t('web.ask.back')" @click="back" />

    <p v-if="failed" role="alert" class="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
    <div v-else-if="!entry" class="card"><MonsterLoader :label="t('web.common.loading')" /></div>

    <template v-else>
      <!-- The same card the dictionary shows, so the learner knows which word this is about. -->
      <WordCard padding="md">
        <LangBadge :code="entry.sourceLang" />
        <WordHeadline class="pt-2" as="h1" :size="headlineSizeFor(entry.original)" :text="entry.original" :emoji="entry.emoji" />
        <template #body>
          <hr class="border-line" />
          <TranslationLines :lines="entry.translations" />
          <EtymologyFold v-if="entry.etymologyEligible" :entry-id="entry.id" :saved="entry.etymology" />
        </template>
      </WordCard>

      <p v-if="thread.length === 0" class="text-base text-ink-muted">{{ t("web.ask.mentorIntro") }}</p>
      <MentorTurns v-if="thread.length > 0 || busy" :turns="thread" :busy="busy" />

      <!-- A chat: the conversation above, the box at the foot of the screen, the one-tap starters right over it. -->
      <div ref="box" class="mt-auto space-y-3">
        <div v-if="thread.length === 0" class="flex flex-wrap gap-2">
          <button v-for="key in STARTERS" :key="key" type="button" class="btn-secondary" :disabled="busy" @click="ask(t(key))">{{ t(key) }}</button>
        </div>
        <ComposerCard
          id="ask-question"
          v-model="question"
          :placeholder="t('web.explore.questionPlaceholder')"
          :submit-label="t('web.ask.send')"
          :max-length="2000"
          :busy="busy"
          @submit="ask(question)"
        >
          <template #notice>
            <p v-if="lockedHint" role="alert" class="rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">{{ t("web.explore.lockedHint") }}</p>
            <LimitNotice v-else-if="limit" :reason="limit.reason" :reset-at="limit.resetAt" />
            <p v-else-if="errorKey" role="alert" class="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t(errorKey, errorParams) }}</p>
          </template>
        </ComposerCard>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import BackLink from "./BackLink.vue";
import { nextTick, onMounted, ref } from "vue";
import { ApiError, api } from "../lib/api";
import { t } from "../lib/i18n";
import type { EntryDetail, MentorTurn } from "../lib/types";
import { headlineSizeFor } from "../lib/word-card";
import ComposerCard from "./ComposerCard.vue";
import EtymologyFold from "./EtymologyFold.vue";
import LangBadge from "./LangBadge.vue";
import LimitNotice from "./LimitNotice.vue";
import MentorTurns from "./MentorTurns.vue";
import MonsterLoader from "./MonsterLoader.vue";
import MonsterThinking from "./MonsterThinking.vue";
import TranslationLines from "./word/TranslationLines.vue";
import WordCard from "./word/WordCard.vue";
import WordHeadline from "./word/WordHeadline.vue";

// One tap starts a useful conversation; typing is optional.
// Straight from the list: going back keeps its search, filters and page, which a fresh /dictionary/ dropped.
function back(event: MouseEvent): void {
  const from = document.referrer ? new URL(document.referrer) : null;
  if (from?.origin !== window.location.origin || from.pathname !== "/dictionary/") return;
  event.preventDefault();
  window.history.back();
}

const STARTERS = ["web.ask.starterExplain", "web.ask.starterUsage", "web.ask.starterExamples"];

const params = new URLSearchParams(window.location.search);
const entryId = Number(params.get("id"));
const entry = ref<EntryDetail | null>(null);
const failed = ref(false);
const busy = ref(false);
const question = ref("");
const box = ref<HTMLElement | null>(null);
const thread = ref<MentorTurn[]>([]);
const lockedHint = ref(false);
const limit = ref<{ reason?: "plan" | "daily_ceiling"; resetAt?: string } | null>(null);
const errorKey = ref<string | null>(null);
const errorParams = ref<Record<string, string | number>>({});

function resetNotices(): void {
  lockedHint.value = false;
  limit.value = null;
  errorKey.value = null;
  errorParams.value = {};
}

function showError(error: unknown): void {
  if (!(error instanceof ApiError)) errorKey.value = "web.common.error";
  else if (error.code === "feature_locked") lockedHint.value = true;
  else if (error.code === "limit")
    limit.value = { reason: error.body.reason === "daily_ceiling" ? "daily_ceiling" : "plan", resetAt: error.body.resetAt };
  else if (error.code === "mentor_limit") {
    errorKey.value = "web.explore.mentorLimit";
    errorParams.value = { limit: error.body.limit ?? 0 };
  } else if (error.status === 504) errorKey.value = "web.translate.timeout";
  else errorKey.value = "web.common.error";
}

async function ask(text: string): Promise<void> {
  const asked = text.trim();
  if (!asked || busy.value) return;
  busy.value = true;
  resetNotices();
  const history = thread.value;
  thread.value = [...history, { role: "user", content: asked }];
  question.value = "";
  try {
    const reply = await api.entryMentor(entryId, { question: asked, history });
    thread.value = [...thread.value, { role: "assistant", content: reply.answer }];
    await nextTick();
    box.value?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  } catch (error) {
    thread.value = history;
    question.value = asked;
    showError(error);
  } finally {
    busy.value = false;
  }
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
