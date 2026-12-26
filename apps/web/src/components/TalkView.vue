<template>
  <section class="space-y-6">
    <BackLink href="/learn/" :label="t('web.nav.learn')" />
    <h1 class="page-title">{{ t("web.talk.title") }}</h1>

    <p v-if="loadFailed" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
    <div v-else-if="!history" class="card"><MonsterLoader :label="t('web.common.loading')" /></div>

    <TalkCall
      v-else-if="stage === 'call'"
      :timing="history.timing"
      :lang="lang"
      :topic="scene"
      :tone="tone"
      :voice="talk.voice()"
      :show-mistakes="liveMistakes"
      @review="talk.finish"
      @close="talk.toSetup"
      @open-history="talk.toSetup"
      @mic-denied="talk.micDenied"
    />

    <template v-else-if="stage === 'review' && detail">
      <TalkReview :detail="detail" @again="talk.toSetup" />
    </template>

    <template v-else>
      <p v-if="noticeKey" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t(noticeKey) }}</p>

      <form class="card space-y-5" @submit.prevent="talk.begin">
        <div v-if="langOptions.length > 1">
          <label for="talk-lang" class="sr-only">{{ t("web.talk.language") }}</label>
          <AppSelect id="talk-lang" v-model="lang" :options="langOptions" />
        </div>
        <div class="flex flex-wrap items-center gap-3">
          <button type="submit" class="btn-primary" :disabled="history.limited">
            <Mic class="size-4" aria-hidden="true" />{{ t("web.talk.start") }}
          </button>
        </div>
        <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
          <button type="button" class="btn-secondary max-w-full whitespace-normal text-center" @click="settingsOpen = true">
            <Settings class="size-4 shrink-0" aria-hidden="true" />{{ t("web.talk.settings") }}
          </button>
          <p v-if="summary" class="min-w-0 break-words text-sm text-ink-muted">{{ summary }}</p>
        </div>
      </form>

      <section class="space-y-3">
        <h2 class="text-2xl font-semibold">{{ t("web.talk.history") }}</h2>
        <p v-if="history.items.length === 0" class="text-ink-muted">{{ t("web.talk.historyEmpty") }}</p>
        <ul v-else class="space-y-3">
          <li v-for="item in history.items" :key="item.id">
            <button
              type="button"
              class="card flex w-full min-w-0 items-center gap-3 !p-4 text-left state-layer"
              :disabled="opening === item.id"
              @click="talk.review(item.id)"
            >
              <LangFlag :code="item.lang" class="shrink-0" />
              <span class="min-w-0 flex-1">
                <span class="block truncate text-base font-semibold">{{ item.topic ? talk.topicName(item.topic) : formatDate(item.startedAt) }}</span>
                <span v-if="historyDetail(item)" class="block text-sm text-ink-muted">{{ historyDetail(item) }}</span>
              </span>
              <ChevronRight class="size-5 shrink-0 text-ink-muted" aria-hidden="true" />
            </button>
          </li>
        </ul>
      </section>
    </template>
    <BottomSheet :open="settingsOpen" @close="settingsOpen = false">
      <template #title>{{ t("web.talk.settings") }}</template>
      <div v-if="history" class="space-y-6">
        <fieldset v-if="history.scenes.length > 0" class="space-y-2">
          <legend class="mb-2 text-sm text-ink-muted">{{ t("web.talk.sceneLegend") }}</legend>
          <div class="flex flex-wrap gap-2">
            <ToggleChip v-for="id in history.scenes" :key="id" :pressed="scene === id" @click="talk.chooseScene(id)">
              {{ t(`web.talk.scene.${id}`) }}
            </ToggleChip>
            <ToggleChip v-for="topic in talk.ownTopics()" :key="topic" :pressed="scene === topic" class="max-w-full" @click="talk.chooseScene(topic)">
              <span class="min-w-0 break-words">{{ topic }}</span>
            </ToggleChip>
          </div>
        </fieldset>
        <fieldset class="space-y-2">
          <legend class="mb-2 text-sm text-ink-muted">{{ t("web.talk.toneLegend") }}</legend>
          <div class="flex flex-wrap gap-2">
            <ToggleChip v-for="id in history.tones" :key="id" :pressed="tone === id" @click="talk.chooseTone(tone === id ? null : id)">
              {{ t(`web.talk.tone.${id}`) }}
            </ToggleChip>
          </div>
          <label for="talk-own-tone" class="block pt-2 text-sm text-ink-muted">{{ t("web.talk.toneOwn") }}</label>
          <input
            id="talk-own-tone"
            :value="talk.typedTone()"
            type="text"
            class="field"
            :maxlength="history.maxToneChars"
            :placeholder="t('web.talk.toneOwnExample')"
            autocomplete="off"
            @input="typeTone"
          />
        </fieldset>
        <fieldset v-if="talk.isVoicePickable()" class="space-y-2">
          <legend class="mb-2 text-sm text-ink-muted">{{ t("web.talk.voiceLegend") }}</legend>
          <ul class="flex flex-wrap gap-x-4 gap-y-3">
            <li v-for="name in history.voices" :key="name" class="flex items-center gap-2">
              <ToggleChip :pressed="talk.voice() === name" @click="talk.chooseVoice(name)">{{ voiceName(name) }}</ToggleChip>
              <button
                type="button"
                class="btn-icon"
                :aria-label="t('web.talk.voiceListen', { name: voiceName(name) })"
                :title="t('web.talk.voiceListen', { name: voiceName(name) })"
                :aria-busy="sampling === name"
                @click="talk.hearVoice(name)"
              >
                <LoaderCircle v-if="sampling === name" class="size-4 animate-spin" aria-hidden="true" />
                <Volume2 v-else class="size-4" aria-hidden="true" />
              </button>
            </li>
          </ul>
          <p v-if="sampleFailed" role="alert" class="text-sm text-danger">{{ t("web.talk.voiceUnavailable") }}</p>
        </fieldset>
        <label class="flex min-h-11 items-center gap-3">
          <input v-model="liveMistakes" type="checkbox" role="switch" class="switch" />
          <span class="min-w-0 text-base">{{ t("web.talk.showMistakes") }}</span>
        </label>
      </div>
    </BottomSheet>
  </section>
</template>

<script setup lang="ts">
import { ChevronRight, LoaderCircle, Mic, Settings, Volume2 } from "lucide-vue-next";
import { computed, onMounted, ref } from "vue";
import { createTalk } from "../client/talk";
import { voiceName } from "../lib/talk-choices";
import type { TalkHistory } from "../lib/talk-types";
import { lang as interfaceLang, t } from "../vue/i18n";
import { languageName, settings } from "../vue/settings";
import { fieldsOf, useScreen } from "../vue/use-screen";
import AppSelect from "./AppSelect.vue";
import BackLink from "./BackLink.vue";
import BottomSheet from "./BottomSheet.vue";
import LangFlag from "./LangFlag.vue";
import MonsterLoader from "./MonsterLoader.vue";
import TalkCall from "./TalkCall.vue";
import TalkReview from "./TalkReview.vue";
import ToggleChip from "./ToggleChip.vue";

const talk = useScreen(createTalk);
const { history, loadFailed, stage, detail, noticeKey, opening, scene, tone, sampling, sampleFailed } = fieldsOf(talk);
const lang = computed({ get: talk.lang, set: talk.chooseLang });
const liveMistakes = computed({ get: () => talk.get().liveMistakes, set: talk.setLiveMistakes });
const summary = computed(talk.summary);
const settingsOpen = ref(false);

const langOptions = computed(() =>
  (settings.value?.learningLangs ?? []).map((code) => ({ value: code, label: languageName(code), lang: code })),
);

function historyDetail(item: TalkHistory["items"][number]): string {
  const parts = [
    item.topic ? formatDate(item.startedAt) : null,
    item.mistakeCount > 0 ? t("web.talk.historyMistakes", { count: item.mistakeCount }) : null,
  ];
  return parts.filter(Boolean).join(" · ");
}
function typeTone(event: Event): void {
  if (event.target instanceof HTMLInputElement) talk.chooseTone(event.target.value);
}
function formatDate(iso: string): string {
  return new Intl.DateTimeFormat(interfaceLang.value, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
}

// The bot's "Open the review" button links here with the call's id.
onMounted(() => talk.open(new URLSearchParams(window.location.search).get("session")));
</script>
