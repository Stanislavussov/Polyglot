<template>
  <section class="space-y-4">
    <BackLink href="/learn/games/" :label="t('web.learn.hub.group.play')" />
    <h1 class="page-title">{{ t("web.slope.title") }}</h1>

    <div v-if="!isLearnt()" class="card space-y-4">
      <p class="text-base">{{ t("web.run.onlyEnglish") }}</p>
      <a href="/settings/" class="btn-primary w-full sm:w-auto">{{ t("web.nav.settings") }}</a>
    </div>

    <SlopeStage
      v-else-if="phase === 'riding'"
      :key="game"
      :ride="ride"
    />

    <div v-else class="card space-y-5">
      <template v-if="phase === 'done' && result">
        <div class="flex items-center gap-4">
          <MonsterFigure class="h-24 shrink-0" :monster="ownMonster" face="happy" />
          <div class="min-w-0 space-y-1">
            <h2 ref="doneTitle" tabindex="-1" class="text-2xl font-semibold outline-none">{{ t("web.slope.done") }}</h2>
            <p class="text-base text-ink-muted">{{ t("web.slope.result", { right: result.right, total: result.pairs, streak: result.streak }) }}</p>
          </div>
        </div>
        <div class="page-action">
          <button type="button" class="btn-primary max-sm:w-full" @click="ride.begin">{{ t("web.slope.again") }}</button>
        </div>
        <GameNext game="slope" language="en" />
        <GamePhrases :key="game" game="slope" :missed="ride.missed()" :right="ride.right()" @listen="ride.listen" />
      </template>
      <template v-else>
        <p class="text-base">{{ t("web.slope.intro") }}</p>
        <p class="text-base text-ink-muted">{{ t("web.slope.controls") }}</p>
      </template>

      <fieldset class="space-y-2">
        <legend class="text-base font-medium">{{ t("web.slope.who") }}</legend>
        <div class="grid gap-2 sm:grid-cols-2">
          <label v-for="topic in TOPICS" :key="topic.kind" class="choice">
            <input type="radio" name="slope-topic" class="size-5 shrink-0" :checked="saved.kind === topic.kind" @change="ride.pickKind(topic.kind)" />
            <span class="min-w-0">
              <span class="block text-base font-semibold">{{ t(`web.slope.${topic.kind}`) }}</span>
              <span lang="en" class="block text-sm font-semibold">{{ topic.example }}</span>
            </span>
          </label>
        </div>
      </fieldset>
      <GameLevel :levels="PAIR_LEVELS" :model-value="level()" @update:model-value="ride.pickLevel" />
      <div>
        <label class="flex min-h-11 cursor-pointer items-center justify-between gap-4">
          <span class="min-w-0 text-base">{{ t("web.feed.calm") }}</span>
          <input type="checkbox" role="switch" class="switch" :checked="calm()" @change="ride.setCalm(checked($event))" />
        </label>
        <label class="flex min-h-11 cursor-pointer items-center justify-between gap-4">
          <span class="min-w-0 text-base">{{ t("web.run.sound") }}</span>
          <input type="checkbox" role="switch" class="switch" :checked="saved.sound" @change="ride.turnSound(checked($event))" />
        </label>
      </div>
      <p v-if="phase === 'failed'" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.slope.failed") }}</p>
      <div v-if="phase !== 'done'" class="page-action">
        <button ref="play" type="button" class="btn-primary max-sm:w-full" @click="ride.begin">{{ t("web.slope.start") }}</button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { PAIR_LEVELS, type PairKind } from "@polyglot/core/slope-pairs";
import { nextTick, ref, watch } from "vue";
import { createSlopeGame } from "../client/slope-game";
import { t } from "../vue/i18n";
import { ownMonster } from "../vue/own-monster";
import { fieldsOf, useScreen } from "../vue/use-screen";
import BackLink from "./BackLink.vue";
import GameLevel from "./GameLevel.vue";
import GameNext from "./GameNext.vue";
import GamePhrases from "./GamePhrases.vue";
import MonsterFigure from "./MonsterFigure.vue";
import SlopeStage from "./SlopeStage.vue";

const TOPICS: readonly { kind: PairKind; example: string }[] = [
  { kind: "phrasal", example: "give up, wake up, grow up" },
  { kind: "collocation", example: "make a mistake, make friends" },
];

const ride = useScreen(createSlopeGame);
const { game, phase, result, saved } = fieldsOf(ride);
const { calm, isLearnt, level } = ride;
const checked = (event: Event): boolean => (event.target as HTMLInputElement).checked;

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
