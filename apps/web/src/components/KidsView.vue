<template>
  <section class="space-y-4">
    <BackLink href="/learn/" :label="t('web.nav.learn')" />
    <h1 class="page-title">{{ t("web.kids.title") }}</h1>

    <div class="card space-y-5">
      <div class="flex items-center gap-4">
        <div class="h-20 shrink-0"><FeedMonster mood="smile" /></div>
        <div role="group" aria-labelledby="kids-age" class="min-w-0 space-y-3">
          <h2 id="kids-age" class="text-2xl font-semibold">{{ t("web.kids.age") }}</h2>
          <div class="flex flex-wrap gap-2">
            <ToggleChip v-for="option in KIDS_AGES" :key="option" :pressed="age === option" @click="pick(option)">{{ option }}</ToggleChip>
          </div>
        </div>
      </div>
      <p v-if="age" class="text-base">{{ t(ABOUT[age]) }}</p>
      <div v-if="level" class="space-y-2">
        <label for="kids-voice" class="block text-base font-medium">{{ t("web.kids.voice") }}</label>
        <AppSelect id="kids-voice" :model-value="voiceLang" :options="voices" @update:model-value="pickVoice" />
        <p class="text-sm text-ink-muted">{{ t("web.kids.voiceNote") }}</p>
      </div>
      <SceneTime v-if="level" />
      <label v-if="level" class="flex min-h-11 cursor-pointer items-center justify-between gap-4">
        <span class="min-w-0 text-base">{{ t("web.kids.music") }}</span>
        <input :checked="musicOn" type="checkbox" role="switch" class="switch" @change="setMusic(($event.target as HTMLInputElement).checked)" />
      </label>
      <p v-if="phase === 'failed'" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
      <div v-if="age" class="page-action">
        <button v-if="level" ref="play" type="button" class="btn-primary w-full sm:w-auto" :disabled="phase === 'loading'" @click="begin">{{ t("web.kids.start") }}</button>
        <a v-else href="/learn/" class="btn-primary w-full sm:w-auto">{{ t("web.kids.toLearn") }}</a>
      </div>
    </div>

    <div v-if="level && stickers.length > 0" class="card space-y-3">
      <h2 class="text-2xl font-semibold">{{ t("web.kids.stickers", { count: stickers.length, total: KIDS_STICKERS.length }) }}</h2>
      <ul class="flex flex-wrap gap-3" aria-hidden="true">
        <li v-for="name in stickers" :key="name" class="size-14"><img :src="`/kids/pictures/${name}.svg`" alt="" class="size-full" /></li>
      </ul>
    </div>

    <KidsStage
      v-if="phase === 'lesson' || phase === 'won' || (phase === 'loading' && inside)"
      :phase="phase"
      :step="step"
      :index="index"
      :count="steps.length"
      :slot="slot"
      :options="options"
      :mood="mood"
      :busy="busy"
      :asking="asking"
      :cheers="cheers"
      :prize="prize"
      :wrong="wrong"
      :hint="hint"
      :sticker="sticker"
      :sleepy="sleepy"
      :tried="tried"
      :open="open"
      :matched="matched"
      :card-hint="cardHint"
      :placed="placed"
      :misfit="misfit"
      :tile-hint="tileHint"
      @leave="end"
      @start="start"
      @repeat="repeat"
      @next="next"
      @tap="tap"
      @turn="turn"
      @put="put"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { lang, t } from "../lib/i18n";
import { KIDS_STICKERS } from "../lib/kids-content";
import type { KidsLevel } from "../lib/kids-lesson";
import { KIDS_VOICE_LANGS, type KidsVoiceLang } from "../lib/kids-lines";
import { musicOn, refreshMusic, setMusic } from "../lib/kids-music";
import { KIDS_AGES, type KidsAge, loadKidsAge, loadKidsVoiceLang, saveKidsAge, saveKidsVoiceLang } from "../lib/kids-store";
import { languageName, settings } from "../lib/settings-store";
import { useKidsGame } from "../lib/use-kids-game";
import AppSelect from "./AppSelect.vue";
import BackLink from "./BackLink.vue";
import FeedMonster from "./FeedMonster.vue";
import KidsStage from "./KidsStage.vue";
import SceneTime from "./SceneTime.vue";
import ToggleChip from "./ToggleChip.vue";

const { asking, busy, cardHint, cheers, choose, done, hint, hush, index, leave, matched, misfit, mood, next, open, options, phase, placed, prize, put, repeat, resume, sleepy, slot, speak, start, step, steps, sticker, tap, tileHint, tried, turn, wrong } = useKidsGame();

const LEVELS: Record<KidsAge, KidsLevel | null> = { "4–6": "little", "7–9": "reader", "10+": null };
const ABOUT = { "4–6": "web.kids.little", "7–9": "web.kids.reader", "10+": "web.kids.older" } as const;
const age = ref(loadKidsAge());
const level = computed(() => (age.value ? LEVELS[age.value] : null));
if (level.value) choose(level.value);

function pick(option: KidsAge): void {
  age.value = option;
  saveKidsAge(option);
  if (level.value) choose(level.value);
}

refreshMusic();

const voiceLang = ref(loadKidsVoiceLang(settings.value?.nativeLang, lang.value, navigator.language));
speak(voiceLang.value);
const voices = computed(() => KIDS_VOICE_LANGS.map((code) => ({ value: code, label: languageName(code), lang: code })));

function pickVoice(code: KidsVoiceLang): void {
  voiceLang.value = code;
  saveKidsVoiceLang(code);
  speak(code);
}

const play = ref<HTMLElement | null>(null);
const stickers = computed(() => KIDS_STICKERS.slice(0, done.value));

// The next lesson loads while the child still looks at the sticker: closing the stage would show the grown-up's page.
const inside = ref(false);
watch(phase, (now) => {
  if (now === "lesson") inside.value = true;
  if (now === "failed" || now === "idle") inside.value = false;
});

function begin(): void {
  // Android hides its own bars this way; an iPhone has no such call and plays inside the browser.
  void document.documentElement.requestFullscreen?.().catch(() => undefined);
  void start();
}

async function end(): Promise<void> {
  leave();
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
  await nextTick();
  play.value?.focus();
}

const onVisibility = (): void => {
  if (document.hidden) hush();
  else resume();
};
onMounted(() => document.addEventListener("visibilitychange", onVisibility));
onBeforeUnmount(() => document.removeEventListener("visibilitychange", onVisibility));
</script>
