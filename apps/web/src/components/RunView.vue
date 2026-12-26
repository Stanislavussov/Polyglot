<template>
  <section class="space-y-4">
    <BackLink href="/learn/games/" :label="t('web.learn.hub.group.play')" />
    <h1 class="page-title">{{ t("web.run.title") }}</h1>

    <div v-if="!isLearnt()" class="card space-y-4">
      <p class="text-base">{{ t("web.run.onlyEnglish") }}</p>
      <a href="/settings/" class="btn-primary w-full sm:w-auto">{{ t("web.nav.settings") }}</a>
    </div>

    <RunStage
      v-else-if="phase === 'running'"
      :key="game"
      :run="run"
    />

    <div v-else class="card space-y-5">
      <template v-if="phase === 'done' && result">
        <div class="flex items-center gap-4">
          <MonsterFigure class="h-24 shrink-0" :monster="ownMonster" :face="result.won ? 'happy' : 'smile'" />
          <div class="min-w-0 space-y-1">
            <h2 ref="doneTitle" tabindex="-1" class="text-2xl font-semibold outline-none">{{ t(result.won ? "web.run.won" : "web.run.over") }}</h2>
            <p v-if="saved.best[level()]" class="text-base font-semibold">{{ record ? t("web.run.record") : t("web.run.best", { count: saved.best[level()] ?? 0 }) }}</p>
          </div>
        </div>
        <p class="text-base text-ink-muted">{{ t("web.run.result", { right: result.right, total: result.gates, streak: result.best, coins: result.coins }) }}</p>
        <div class="page-action">
          <button type="button" class="btn-primary max-sm:w-full" :disabled="topics().length === 0" @click="run.begin">{{ t("web.run.again") }}</button>
        </div>
        <GameNext game="run" language="en" />
        <GamePhrases :key="game" game="run" :missed="run.missed()" :right="run.right()" @listen="run.listen" />
      </template>
      <template v-else>
        <div class="flex items-center gap-4">
          <MonsterFigure class="h-20 shrink-0" :monster="ownMonster" face="smile" />
          <p class="min-w-0 text-base">{{ t("web.run.intro") }}</p>
        </div>
        <p class="text-base text-ink-muted">{{ t("web.run.controls") }}</p>
      </template>

      <button type="button" class="btn-secondary max-sm:w-full" @click="shopping = true">
        <Coins class="size-5" aria-hidden="true" />{{ t("web.run.shop.open", { count: saved.coins }) }}
      </button>
      <RunShop :open="shopping" :wallet="saved" :three-lives="saved.threeLives" @buy="run.purchase" @close="shopping = false" />

      <div class="space-y-2">
        <p class="text-base font-medium">{{ t("web.run.topics") }}</p>
        <AppChecks
          :label="t('web.run.topics')"
          :model-value="topics()"
          :options="topicOptions"
          :all-label="t('web.run.topics.all')"
          :none-label="t('web.run.topics.none')"
          @update:model-value="run.pickTopics"
        />
      </div>
      <GameLevel :levels="RUN_LEVELS" :model-value="level()" @update:model-value="run.pickLevel" />
      <div>
        <label class="flex min-h-11 cursor-pointer items-center justify-between gap-4">
          <span class="min-w-0 text-base">{{ t("web.feed.calm") }}</span>
          <input type="checkbox" role="switch" class="switch" :checked="calm()" @change="run.setCalm(checked($event))" />
        </label>
        <label class="flex min-h-11 cursor-pointer items-center justify-between gap-4 py-1">
          <span class="min-w-0">
            <span class="block text-base">{{ t("web.games.threeLives") }}</span>
            <span class="mt-1 block text-sm text-ink-muted">{{ t("web.games.threeLivesHint") }}</span>
            <span v-if="lifeKept()" class="mt-1 block text-sm text-ink-muted">{{ t("web.run.shop.life.kept", { count: saved.bag.life }) }}</span>
          </span>
          <input type="checkbox" role="switch" class="switch" :checked="saved.threeLives" @change="run.setThreeLives(checked($event))" />
        </label>
        <label class="flex min-h-11 cursor-pointer items-center justify-between gap-4">
          <span class="min-w-0 text-base">{{ t("web.run.sound") }}</span>
          <input type="checkbox" role="switch" class="switch" :checked="saved.sound" @change="run.turnSound(checked($event))" />
        </label>
        <label v-if="saved.sound" class="flex min-h-11 cursor-pointer items-center justify-between gap-4">
          <span class="min-w-0 text-base">{{ t("web.run.voice") }}</span>
          <input type="checkbox" role="switch" class="switch" :checked="saved.voice" @change="run.setVoice(checked($event))" />
        </label>
      </div>
      <p v-if="phase === 'failed'" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.run.failed") }}</p>
      <div class="flex flex-wrap gap-2">
        <div v-if="phase !== 'done'" class="page-action max-sm:w-full">
          <button ref="play" type="button" class="btn-primary max-sm:w-full" :disabled="topics().length === 0" @click="run.begin">{{ t("web.run.start") }}</button>
        </div>
        <a href="/monster/" class="btn-secondary max-sm:w-full">{{ t("web.monster.title") }}</a>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { RUN_LEVELS, RUN_TOPICS } from "@polyglot/core/run-phrases";
import { Coins } from "lucide-vue-next";
import { computed, nextTick, ref, watch } from "vue";
import { createRunGame } from "../client/run-game";
import { topicExample } from "../lib/phrase-run/topics";
import { t } from "../vue/i18n";
import { ownMonster } from "../vue/own-monster";
import { fieldsOf, useScreen } from "../vue/use-screen";
import AppChecks from "./AppChecks.vue";
import BackLink from "./BackLink.vue";
import GameLevel from "./GameLevel.vue";
import GameNext from "./GameNext.vue";
import GamePhrases from "./GamePhrases.vue";
import MonsterFigure from "./MonsterFigure.vue";
import RunShop from "./RunShop.vue";
import RunStage from "./RunStage.vue";

const run = useScreen(createRunGame);
const { game, phase, record, result, saved } = fieldsOf(run);
const { calm, isLearnt, level, lifeKept, topics } = run;

const checked = (event: Event): boolean => (event.target as HTMLInputElement).checked;
const topicOptions = computed(() =>
  RUN_TOPICS.map((value) => ({
    value,
    label: t(`web.run.topic.${value}`),
    example: topicExample(value, level()),
    exampleLang: "en",
  })),
);
const shopping = ref(false);

const play = ref<HTMLElement | null>(null);
const doneTitle = ref<HTMLElement | null>(null);
watch(
  () => phase.value,
  async (now) => {
    await nextTick();
    if (now === "intro") play.value?.focus({ preventScroll: true });
    if (now !== "done") return;
    doneTitle.value?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  },
);
</script>
