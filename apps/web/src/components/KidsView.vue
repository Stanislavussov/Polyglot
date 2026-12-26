<template>
  <section class="space-y-4">
    <BackLink href="/learn/" :label="t('web.nav.learn')" />
    <h1 class="page-title">{{ t("web.kids.title") }}</h1>

    <div class="card space-y-5">
      <div class="flex items-center gap-4">
        <div class="h-20 shrink-0"><FeedMonster mood="smile" /></div>
        <p class="min-w-0 text-base">{{ t("web.kids.about") }}</p>
      </div>
      <div class="space-y-2">
        <label for="kids-voice" class="block text-base font-medium">{{ t("web.kids.voice") }}</label>
        <AppSelect id="kids-voice" :model-value="voiceLang" :options="voices" @update:model-value="game.pickVoice" />
        <p class="text-sm text-ink-muted">{{ t("web.kids.voiceNote") }}</p>
      </div>
      <SceneTime />
      <label class="flex min-h-11 cursor-pointer items-center justify-between gap-4">
        <span class="min-w-0 text-base">{{ t("web.kids.music") }}</span>
        <input :checked="music" type="checkbox" role="switch" class="switch" @change="game.setMusic(($event.target as HTMLInputElement).checked)" />
      </label>
      <p v-if="phase === 'failed'" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
      <div class="page-action">
        <button ref="play" type="button" class="btn-primary w-full sm:w-auto" :disabled="phase === 'loading'" @click="begin">{{ t("web.kids.start") }}</button>
      </div>
    </div>

    <div v-if="stickers.length > 0" class="card space-y-3">
      <h2 class="text-2xl font-semibold">{{ t("web.kids.stickers", { count: stickers.length, total: KIDS_STICKERS.length }) }}</h2>
      <ul class="flex flex-wrap gap-3" aria-hidden="true">
        <li v-for="name in stickers" :key="name" class="size-14"><img :src="`/kids/pictures/${name}.svg`" alt="" class="size-full" /></li>
      </ul>
    </div>

    <KidsStage v-if="phase === 'lesson' || phase === 'won' || (phase === 'loading' && inside)" :game="game" @leave="end" />
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { createKidsGame } from "../client/kids-game";
import { KIDS_STICKERS } from "../lib/kids-content";
import { KIDS_VOICE_LANGS } from "../lib/kids-lines";
import { t } from "../vue/i18n";
import { languageName } from "../vue/settings";
import { fieldsOf, useScreen } from "../vue/use-screen";
import AppSelect from "./AppSelect.vue";
import BackLink from "./BackLink.vue";
import FeedMonster from "./FeedMonster.vue";
import KidsStage from "./KidsStage.vue";
import SceneTime from "./SceneTime.vue";

const game = useScreen(createKidsGame);
const { music, phase, voiceLang } = fieldsOf(game);
const voices = computed(() => KIDS_VOICE_LANGS.map((code) => ({ value: code, label: languageName(code), lang: code })));

const play = ref<HTMLElement | null>(null);
const stickers = computed(() => KIDS_STICKERS.slice(0, game.done()));

// The next lesson loads while the child still looks at the sticker: closing the stage would show the grown-up's page.
const inside = ref(false);
watch(phase, (now) => {
  if (now === "lesson") inside.value = true;
  if (now === "failed" || now === "idle") inside.value = false;
});

function begin(): void {
  // Android hides its own bars this way; an iPhone has no such call and plays inside the browser.
  void document.documentElement.requestFullscreen?.().catch(() => undefined);
  void game.start();
}

async function end(): Promise<void> {
  game.leave();
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
  await nextTick();
  play.value?.focus();
}
</script>
