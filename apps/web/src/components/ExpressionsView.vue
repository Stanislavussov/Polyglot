<template>
  <section class="space-y-4">
    <a href="/learn/" class="-my-2 inline-flex min-h-11 items-center text-sm text-ink-muted hover:underline">{{ t("web.learn.back") }}</a>
    <h1 class="page-title">{{ t("web.learn.expressions") }}</h1>

    <div v-if="busy" class="card"><MonsterLoader :label="t('web.learn.expr.generating')" /></div>
    <LimitNotice v-else-if="limit" :reason="limit.reason" :reset-at="limit.resetAt" />
    <div v-else-if="failed" role="alert" class="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
      <span>{{ t("web.learn.expr.failed") }}</span>
      <button type="button" class="btn-secondary" @click="next">{{ t("web.common.retry") }}</button>
    </div>

    <article v-if="expression && !busy" class="card space-y-3" aria-live="polite">
      <h2 class="text-2xl font-bold">{{ expression.expression }}</h2>
      <p v-if="expression.translation" class="italic">{{ expression.translation }}</p>
      <p>{{ expression.meaning }}</p>
      <p v-if="source" class="flex items-center gap-2 text-sm text-ink-muted">
        <component :is="source.icon" class="size-4 shrink-0" aria-hidden="true" />{{ source.text }}
      </p>
      <p class="border-l-2 border-line pl-3 text-sm font-medium">{{ expression.example }}</p>
      <div class="flex flex-wrap gap-2 pt-2">
        <!-- The bot's save button translates the expression and lands on its card, which carries the save. -->
        <a class="btn-secondary" :href="`/translate/?q=${encodeURIComponent(expression.expression)}`">{{ t("web.learn.expr.save") }}</a>
        <button type="button" class="btn-primary" @click="next">{{ t("web.learn.expr.more") }}</button>
      </div>
    </article>
  </section>
</template>

<script setup lang="ts">
import { BookOpen, Film, Landmark, Lightbulb, MessagesSquare, Music, Trophy, Tv, User } from "lucide-vue-next";
import { type Component, computed, onMounted, ref } from "vue";
import { ApiError } from "../lib/api";
import { t } from "../lib/i18n";
import { type Expression, learnApi } from "../lib/learn-api";
import LimitNotice from "./LimitNotice.vue";
import MonsterLoader from "./MonsterLoader.vue";

const SOURCE_ICONS: Record<string, Component> = {
  film: Film,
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

const expression = ref<Expression | null>(null);
const busy = ref(false);
const failed = ref(false);
const limit = ref<{ reason?: "plan" | "daily_ceiling"; resetAt?: string } | null>(null);

const source = computed(() => {
  const current = expression.value;
  if (!current) return null;
  const icon = SOURCE_ICONS[current.sourceKind] ?? Lightbulb;
  const title = current.sourceTitle?.trim();
  if (title) return { icon, text: title };
  return current.sourceKind === "folk" ? { icon, text: t("web.learn.expr.folk") } : null;
});

async function next(): Promise<void> {
  if (busy.value) return;
  busy.value = true;
  failed.value = false;
  limit.value = null;
  try {
    const fresh = (await learnApi.expression(shown.slice(-AVOID_SIZE))).expression;
    expression.value = fresh;
    shown.push(fresh.expression);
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
