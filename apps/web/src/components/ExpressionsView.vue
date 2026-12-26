<template>
  <section class="space-y-4">
    <BackLink href="/learn/" :label="t('web.nav.learn')" />
    <h1 class="page-title">{{ t("web.learn.expressions") }}</h1>

    <div v-if="busy" class="card"><MonsterLoader :label="t('web.learn.expr.generating')" /></div>
    <LimitNotice v-else-if="limit" :reason="limit.reason" :reset-at="limit.resetAt" />
    <div v-else-if="failed" role="alert" class="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">
      <span>{{ t("web.learn.expr.failed") }}</span>
      <button type="button" class="btn-secondary" @click="next">{{ t("web.common.retry") }}</button>
    </div>

    <WordCard v-if="expression && !busy" as="article" aria-live="polite">
      <div class="flex min-h-9 items-center justify-between gap-2">
        <div class="flex min-w-0 flex-1 items-center gap-2.5 text-sm">
          <LangBadge yielding :code="expression.lang" />
          <SpeakButton
            v-if="expression.audio"
            :expression-token="expression.audio.token"
            :lang="expression.lang"
            :text="expression.expression"
            :access="expression.audio.access"
            @locked="showPlansFor"
            @notice="toast(t($event))"
          />
        </div>
        <WordExploreMenu :explore="explore" />
      </div>
      <WordHeadline as="h2" size="lg" :text="expression.expression" />
      <template #body>
        <TranslationLines v-if="expression.translation && nativeLang" :lines="[{ lang: nativeLang, text: expression.translation }]" />
        <p>{{ expression.meaning }}</p>
        <p v-if="source" class="flex items-center gap-2 text-sm text-ink-muted">
          <component :is="source.icon" class="size-4 shrink-0" aria-hidden="true" />{{ source.title }}
        </p>
        <p class="border-l-2 border-line pl-3 text-base font-medium">{{ expression.example }}</p>
        <WordEtymology :explore="explore" />
        <WordExplorePanel :explore="explore" />
      </template>
      <template #footer>
        <div class="page-action flex flex-wrap items-center justify-end gap-2">
          <!-- The bot's save button translates the expression and lands on its card, which carries the save. -->
          <a class="btn-secondary" :href="`/translate/?q=${encodeURIComponent(expression.expression)}`">{{ t("web.learn.expr.save") }}</a>
          <button type="button" class="btn-primary" @click="next">{{ t("web.learn.expr.more") }}</button>
        </div>
      </template>
    </WordCard>
  </section>
</template>

<script setup lang="ts">
import BackLink from "./BackLink.vue";
import { BookOpen, Clapperboard, Landmark, Lightbulb, MessagesSquare, Music, Trophy, Tv, User } from "lucide-vue-next";
import { type Component, computed, onMounted, ref } from "vue";
import { ApiError } from "../lib/api";
import { t } from "../lib/i18n";
import { showPlansFor } from "../lib/paid-features";
import { planLangIn } from "../lib/path-stage";
import { practiceStep } from "../lib/practice-log";
import { expressionCard } from "../lib/explore-cards";
import { type Expression, learnApi } from "../lib/learn-api";
import { toast } from "../lib/toast";
import { useWordExplore } from "../lib/use-word-explore";
import LimitNotice from "./LimitNotice.vue";
import MonsterLoader from "./MonsterLoader.vue";
import { settings } from "../lib/settings-store";
import SpeakButton from "./SpeakButton.vue";
import TranslationLines from "./word/TranslationLines.vue";
import WordCard from "./word/WordCard.vue";
import LangBadge from "./LangBadge.vue";
import WordHeadline from "./word/WordHeadline.vue";
import WordExploreMenu from "./WordExploreMenu.vue";
import WordEtymology from "./WordEtymology.vue";
import WordExplorePanel from "./WordExplorePanel.vue";

const SOURCE_ICONS: Record<string, Component> = {
  film: Clapperboard,
  series: Tv,
  book: BookOpen,
  person: User,
  song: Music,
  folk: MessagesSquare,
  history: Landmark,
  sport: Trophy,
  other: Lightbulb,
};
// The server takes up to ten to steer away from; one alone let "more" bounce between two favourites.
const AVOID_SIZE = 10;
const shown: string[] = [];
const planLang = planLangIn(window.location.search);

const expression = ref<Expression | null>(null);
const nativeLang = computed(() => settings.value?.nativeLang ?? null);
const explore = useWordExplore(() =>
  expression.value
    ? { kind: "card", card: expressionCard(expression.value, nativeLang.value), key: `expression:${expression.value.expression}` }
    : null,
);
const busy = ref(false);
const failed = ref(false);
const limit = ref<{ reason?: "plan" | "daily_ceiling"; resetAt?: string } | null>(null);

const source = computed(() => {
  const shown = expression.value;
  if (!shown) return null;
  const icon = SOURCE_ICONS[shown.sourceKind] ?? Lightbulb;
  const title = shown.sourceTitle?.trim();
  if (title) return { icon, title };
  return shown.sourceKind === "folk" ? { icon, title: t("web.learn.expr.folk") } : null;
});

async function next(): Promise<void> {
  if (busy.value) return;
  busy.value = true;
  failed.value = false;
  limit.value = null;
  practiceStep("expressions", "started");
  try {
    const fresh = (await learnApi.expression(shown.slice(-AVOID_SIZE), planLang)).expression;
    expression.value = fresh;
    shown.push(fresh.expression);
    practiceStep("expressions", "finished");
  } catch (err) {
    if (err instanceof ApiError && err.code === "limit")
      limit.value = { reason: err.body.reason as "plan" | "daily_ceiling", resetAt: err.body.resetAt };
    else failed.value = true;
  } finally {
    busy.value = false;
  }
}

onMounted(next);
</script>
