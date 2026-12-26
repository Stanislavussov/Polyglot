<template>
  <section class="space-y-4">
    <BackLink href="/learn/games/" :label="t('web.learn.hub.group.play')" />
    <h1 class="page-title">{{ t("web.learn.hub.radio.title") }}</h1>

    <div v-if="settings && !isLearnt()" class="card space-y-4">
      <p class="text-base">{{ t("web.run.onlyEnglish") }}</p>
      <a href="/settings/" class="btn-primary w-full sm:w-auto">{{ t("web.nav.settings") }}</a>
    </div>

    <div v-else-if="wave" class="game-type card game space-y-4">
      <div class="flex items-center justify-between gap-4">
        <StepProgress :current="index + 1" :total="waves.length" />
        <button type="button" role="switch" :aria-checked="saved.sound" class="btn-icon shrink-0" :aria-label="t('web.run.sound')" :title="t('web.run.sound')" @click="radio.turnSound(!saved.sound)">
          <component :is="saved.sound ? Volume2 : VolumeX" class="size-5" aria-hidden="true" />
        </button>
      </div>

      <div :class="['table gap-6', { seeking: stage === 'seek' }]">
        <RadioSet ref="set" :at="at" :near="radio.near()" :status="radio.status()" :tuning="stage === 'seek'" @tune="radio.tune">
          <template v-if="!mute()" #default><div class="flex flex-wrap justify-center gap-2">
            <button type="button" class="btn-secondary flex-1 !px-3" @click="hear()"><Volume2 class="size-4 shrink-0" aria-hidden="true" />{{ t("web.audio.listen") }}</button>
            <button type="button" class="btn-secondary flex-1 !px-3" @click="hear(true)"><Turtle class="size-4 shrink-0" aria-hidden="true" />{{ t("web.radio.slow") }}</button>
          </div></template>
        </RadioSet>

        <div v-if="stage === 'seek'" class="min-w-0 space-y-2">
          <h2 class="text-2xl font-semibold">{{ t("web.radio.seek") }}</h2>
          <p class="text-base">{{ t(mute() ? "web.radio.seek.mute" : "web.radio.seek.how") }}</p>
        </div>

        <form v-else-if="stage === 'build'" class="min-w-0 space-y-4" @submit.prevent="radio.check">
          <div class="space-y-1">
            <h2 id="radio-task" ref="heading" tabindex="-1" class="scroll-mt-20 text-xl font-semibold outline-none">{{ t(mute() ? "web.radio.ask.mute" : "web.radio.ask") }}</h2>
            <p v-if="noClip" role="alert" class="text-sm text-danger">{{ t("web.radio.noClip") }}</p>
            <p v-if="mute() && meaning" :lang="meaning.lang" class="break-words text-xl">{{ meaning.text }}</p>
          </div>
          <SentenceTiles :key="index" :model-value="placed" :tiles="wave.tiles" lang="en" task-id="radio-task" :wrong="wrong" @update:model-value="radio.place($event as readonly Tile[])" />
          <!-- The height of two lines is held, so the buttons stay where the finger left them. -->
          <p role="status" class="flex min-h-12 items-center text-base">{{ radio.message() }}</p>
          <div class="page-action flex flex-wrap gap-2">
            <button type="submit" class="btn-primary flex-1" :disabled="placed.length === 0">{{ t("web.rules.check") }}</button>
            <button type="button" class="btn-secondary" @click="radio.giveUp">{{ t("web.radio.show") }}</button>
          </div>
        </form>

        <div v-else class="min-w-0 space-y-4">
          <!-- A caught phrase is seen at a glance: colour, tick and size together. An opened answer stays plain. -->
          <div :class="['space-y-2 rounded-3xl p-4', shown ? 'bg-surface-muted' : 'solved bg-hue-green-soft']">
            <p v-if="shown" class="text-base text-ink-muted">{{ t("web.radio.shown") }}</p>
            <p v-else class="flex items-center gap-3 text-2xl font-bold text-hue-green">
              <span class="tick grid size-11 shrink-0 place-items-center rounded-full bg-hue-green text-hue-green-soft"><Check class="size-7" :stroke-width="3" aria-hidden="true" /></span>
              {{ t("web.snake.solved") }}
            </p>
            <h2 ref="heading" tabindex="-1" lang="en" class="scroll-mt-40 break-words text-2xl font-semibold outline-none">{{ radio.said() }}</h2>
            <p v-if="meaning" :lang="meaning.lang" class="break-words text-base">{{ meaning.text }}</p>
          </div>
          <div class="space-y-2">
            <p id="radio-words" class="text-base text-ink-muted">{{ t("web.radio.words") }}</p>
            <div class="flex flex-wrap gap-2" role="group" aria-labelledby="radio-words">
              <button
                v-for="word in new Set(wave.words)"
                :key="word"
                type="button"
                class="filter-chip !text-base"
                :aria-pressed="words.saved.value.has(word)"
                :aria-label="`${t(words.saved.value.has(word) ? 'web.translate.saved' : 'web.translate.save')}: ${word}`"
                @click="radio.keep(word)"
              >
                <span lang="en">{{ word }}</span>
                <component :is="words.saved.value.has(word) ? Check : BookmarkPlus" class="size-4 shrink-0" aria-hidden="true" />
              </button>
            </div>
            <template v-if="failedWord()">
              <LimitNotice v-if="words.limit.value" :reset-at="words.limit.value.resetAt" />
              <p v-else role="alert" class="text-sm text-danger">{{ failedWord() }}: {{ t("web.common.error") }}</p>
            </template>
          </div>
          <div class="page-action">
            <button type="button" class="btn-primary w-full sm:w-auto" @click="radio.next">{{ t(index === waves.length - 1 ? "web.welcome.finish" : "web.radio.next") }}</button>
          </div>
        </div>
      </div>
    </div>

    <div v-else class="card space-y-5">
      <template v-if="phase === 'done'">
        <div class="flex items-center gap-4">
          <MonsterFigure class="h-20 shrink-0" :monster="ownMonster" face="happy" />
          <h2 ref="heading" tabindex="-1" class="min-w-0 text-2xl font-semibold outline-none">{{ t("web.radio.done") }}</h2>
        </div>
        <GamePhrases :key="game" game="radio" :missed="radio.missed()" :right="radio.right()" @listen="radio.listen" />
      </template>
      <p v-else class="text-base">{{ t("web.radio.intro") }}</p>

      <GameLevel :levels="RUN_LEVELS" :model-value="radio.level()" @update:model-value="radio.pickLevel" />
      <label class="flex min-h-11 cursor-pointer items-center justify-between gap-4">
        <span class="min-w-0 text-base">{{ t("web.run.sound") }}</span>
        <input type="checkbox" role="switch" class="switch" :checked="saved.sound" @change="radio.setSound(($event.target as HTMLInputElement).checked)" />
      </label>
      <p v-if="phase === 'failed'" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.slope.failed") }}</p>
      <div class="page-action">
        <button type="button" class="btn-primary w-full sm:w-auto" @click="radio.begin">{{ t(phase === "done" ? "web.snake.again" : "web.radio.start") }}</button>
      </div>
      <GameNext v-if="phase === 'done'" game="radio" language="en" />
    </div>
  </section>
</template>

<script setup lang="ts">
import { RUN_LEVELS } from "@polyglot/core/run-phrases";
import { BookmarkPlus, Check, Turtle, Volume2, VolumeX } from "lucide-vue-next";
import { computed, nextTick, useTemplateRef, watch } from "vue";
import { createRadioGame } from "../client/radio-game";
import type { Tile } from "../lib/radio/radio";
import { t } from "../vue/i18n";
import { ownMonster } from "../vue/own-monster";
import { settings } from "../vue/settings";
import { fieldsOf, useScreen } from "../vue/use-screen";
import BackLink from "./BackLink.vue";
import GameLevel from "./GameLevel.vue";
import GameNext from "./GameNext.vue";
import GamePhrases from "./GamePhrases.vue";
import LimitNotice from "./LimitNotice.vue";
import MonsterFigure from "./MonsterFigure.vue";
import RadioSet from "./RadioSet.vue";
import SentenceTiles, { type SentenceTile } from "./SentenceTiles.vue";
import StepProgress from "./StepProgress.vue";

const radio = useScreen(createRadioGame);
const { at, game, index, noClip, phase, placed, saved, shown, stage, waves, wrong } = fieldsOf(radio);
const { failedWord, hear, isLearnt, mute } = radio;
const wave = computed(radio.wave);
const meaning = computed(radio.meaning);
const words = fieldsOf(radio.words);

const set = useTemplateRef<InstanceType<typeof RadioSet>>("set");
const heading = useTemplateRef<HTMLElement>("heading");
watch([phase, stage, index, game], async () => {
  if (phase.value === "intro" || phase.value === "failed") return;
  await nextTick();
  if (phase.value === "playing" && stage.value === "seek") return set.value?.takeUp();
  heading.value?.focus();
  if (phase.value === "done") window.scrollTo({ top: 0 });
});
</script>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .solved {
    animation: arrive 0.3s ease-out;
  }
  .tick {
    animation: pop 0.5s 0.1s cubic-bezier(0.3, 1.6, 0.5, 1) backwards;
  }
}
@keyframes arrive {
  from {
    opacity: 0;
    transform: scale(0.96);
  }
}
@keyframes pop {
  from {
    transform: scale(0);
  }
}
.game {
  container-type: inline-size;
}
.table {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
}
/* By the room the card has, not by the screen: beside the open menu a tablet's card is a phone's. */
@container (min-width: 36rem) {
  .table {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr);
    align-items: start;
  }
  /* On a phone on its side the receiver takes the whole width while it is tuned. */
  @media (max-height: 480px) {
    .table.seeking {
      grid-template-columns: minmax(0, 1fr);
    }
  }
}
</style>
