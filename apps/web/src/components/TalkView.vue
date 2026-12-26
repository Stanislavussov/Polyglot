<template>
  <section class="space-y-6">
    <BackLink href="/learn/" :label="t('web.nav.learn')" />
    <h1 class="page-title">{{ t("web.talk.title") }}</h1>

    <p v-if="loadFailed" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
    <div v-else-if="!history" class="card"><MonsterLoader :label="t('web.common.loading')" /></div>

    <TalkCall
      v-else-if="stage === 'call'"
      :timing="history.timing"
      :lang="practiceLang"
      :topic="scene"
      :tone="tone"
      :voice="voice"
      :show-mistakes="liveMistakes"
      @review="finish"
      @close="backToSetup"
      @open-history="backToSetup"
      @mic-denied="micDenied"
    />

    <template v-else-if="stage === 'review' && detail">
      <TalkReview :detail="detail" @again="backToSetup" />
    </template>

    <template v-else>
      <p v-if="noticeText" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ noticeText }}</p>

      <form class="card space-y-5" @submit.prevent="begin">
        <div v-if="langOptions.length > 1">
          <label for="talk-lang" class="sr-only">{{ t("web.talk.language") }}</label>
          <AppSelect id="talk-lang" v-model="practiceLang" :options="langOptions" />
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
          <p v-if="choiceSummary" class="min-w-0 break-words text-sm text-ink-muted">{{ choiceSummary }}</p>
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
              @click="open(item.id)"
            >
              <LangFlag :code="item.lang" class="shrink-0" />
              <span class="min-w-0 flex-1">
                <span class="block break-words text-base font-semibold">{{ item.topic ? topicLabel(item.topic) : formatDate(item.startedAt) }}</span>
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
            <ToggleChip v-for="id in history.scenes" :key="id" :pressed="scene === id" @click="scene = scene === id ? null : id">
              {{ sceneLabel(id) }}
            </ToggleChip>
            <ToggleChip v-for="topic in ownTopics" :key="topic" :pressed="scene === topic" class="max-w-full" @click="scene = scene === topic ? null : topic">
              <span class="min-w-0 break-words">{{ topic }}</span>
            </ToggleChip>
          </div>
        </fieldset>
        <fieldset class="space-y-2">
          <legend class="mb-2 text-sm text-ink-muted">{{ t("web.talk.toneLegend") }}</legend>
          <div class="flex flex-wrap gap-2">
            <ToggleChip v-for="id in history.tones" :key="id" :pressed="tone === id" @click="chooseTone(tone === id ? null : id)">
              {{ t(`web.talk.tone.${id}`) }}
            </ToggleChip>
          </div>
          <label for="talk-own-tone" class="block pt-2 text-sm text-ink-muted">{{ t("web.talk.toneOwn") }}</label>
          <input
            id="talk-own-tone"
            :value="typedTone"
            type="text"
            class="field"
            :maxlength="history.maxToneChars"
            :placeholder="t('web.talk.toneOwnExample')"
            autocomplete="off"
            @input="typeTone"
          />
        </fieldset>
        <fieldset v-if="voicePickable" class="space-y-2">
          <legend class="mb-2 text-sm text-ink-muted">{{ t("web.talk.voiceLegend") }}</legend>
          <ul class="flex flex-wrap gap-x-4 gap-y-3">
            <li v-for="name in history.voices" :key="name" class="flex items-center gap-2">
              <ToggleChip :pressed="voice === name" @click="chooseVoice(name)">{{ voiceName(name) }}</ToggleChip>
              <VoiceSampleButton
                :voice="name"
                :lang="practiceLang"
                :label="t('web.talk.voiceListen', { name: voiceName(name) })"
                @failed="voiceNotice = true"
              />
            </li>
          </ul>
          <p v-if="voiceNotice" role="alert" class="text-sm text-danger">{{ t("web.talk.voiceUnavailable") }}</p>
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
import { ChevronRight, Mic, Settings } from "lucide-vue-next";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { ApiError } from "../lib/api";
import { lang, t } from "../lib/i18n";
import { myTopics, topicName } from "../lib/path-topics";
import { practiceStep } from "../lib/practice-log";
import { releaseMicStream } from "../lib/mic-stream";
import { languageName, settings } from "../lib/settings-store";
import { type TalkDetail, type TalkHistory, talkApi } from "../lib/talk-api";
import { ownTone, pickOffered, rememberTone, rememberVoice, storedTone, storedVoice, voiceName } from "../lib/talk-choices";
import AppSelect from "./AppSelect.vue";
import BackLink from "./BackLink.vue";
import BottomSheet from "./BottomSheet.vue";
import LangFlag from "./LangFlag.vue";
import MonsterLoader from "./MonsterLoader.vue";
import TalkCall from "./TalkCall.vue";
import TalkReview from "./TalkReview.vue";
import ToggleChip from "./ToggleChip.vue";
import VoiceSampleButton from "./VoiceSampleButton.vue";

const LIVE_MISTAKES_KEY = "talk.liveMistakes";

const history = ref<TalkHistory | null>(null);
const loadFailed = ref(false);
const stage = ref<"setup" | "call" | "review">("setup");
const detail = ref<TalkDetail | null>(null);
const liveMistakes = ref(readLiveMistakes());
const noticeText = ref<string | null>(null);
const opening = ref<string | null>(null);

// Beginners can turn the live marks off so the talk keeps flowing; the choice sticks per device.
function readLiveMistakes(): boolean {
  try {
    return localStorage.getItem(LIVE_MISTAKES_KEY) !== "0";
  } catch {
    return true;
  }
}

watch(liveMistakes, (on) => {
  try {
    localStorage.setItem(LIVE_MISTAKES_KEY, on ? "1" : "0");
  } catch {
    // Storage off: the choice lasts this visit.
  }
});

// None picked is a free talk: the topic is a suggestion, never a step to get through.
const scene = ref<string | null>(null);

function sceneLabel(id: string): string {
  return t(`web.talk.scene.${id}`);
}

function historyDetail(item: TalkHistory["items"][number]): string {
  const parts = [
    item.topic ? formatDate(item.startedAt) : null,
    item.mistakeCount > 0 ? t("web.talk.historyMistakes", { count: item.mistakeCount }) : null,
  ];
  return parts.filter(Boolean).join(" · ");
}

// Older calls may carry a typed topic, shown as written.
function topicLabel(topic: string): string {
  return history.value?.scenes.includes(topic) ? sceneLabel(topic) : topic;
}

// The topics of the Path that are no scene already; the call takes them by name.
const ownTopics = computed(() => myTopics.value.filter((topic) => !history.value?.scenes.includes(topic)).map(topicName));

const learningLangs = computed(() => settings.value?.learningLangs ?? []);
const langOptions = computed(() =>
  learningLangs.value.map((code) => ({ value: code, label: languageName(code), lang: code })),
);
const chosenLang = ref<string | undefined>(undefined);
// Until the learner picks, the call continues in the language of their last talk.
const practiceLang = computed<string | undefined>({
  get: () => {
    const candidates = [chosenLang.value, history.value?.items[0]?.lang, learningLangs.value[0]];
    return candidates.find((code) => code !== undefined && learningLangs.value.includes(code));
  },
  set: (code) => {
    chosenLang.value = code;
  },
});

// Until the learner picks, the tutor keeps the tone and voice of their last visit on this device.
// A tone is one of ours or the learner's own words; the newer of the two wins.
const chosenTone = ref<string | null | undefined>(undefined);
const tone = computed(() => {
  if (chosenTone.value !== undefined) return chosenTone.value;
  const stored = storedTone();
  return stored && stored.trim() !== "" ? stored : null;
});
const typedTone = computed(() => ownTone(tone.value, history.value?.tones ?? []));

// Saved on the tap, not on "Start": the sheet is often closed without starting a talk.
function chooseTone(next: string | null): void {
  chosenTone.value = next;
  rememberTone(next);
}

function typeTone(event: Event): void {
  if (!(event.target instanceof HTMLInputElement)) return;
  chooseTone(event.target.value.trim() === "" ? null : event.target.value);
}
const chosenVoice = ref<string | undefined>(undefined);
const voice = computed(() => {
  const offered = history.value?.voices ?? [];
  return pickOffered(chosenVoice.value ?? storedVoice(), offered, offered[0]);
});
const voicePickable = computed(
  () =>
    (history.value?.voices.length ?? 0) > 1 &&
    !(practiceLang.value !== undefined && history.value?.fixedVoiceLangs.includes(practiceLang.value)),
);
const voiceNotice = ref(false);
const settingsOpen = ref(false);

function chooseVoice(name: string): void {
  chosenVoice.value = name;
  voiceNotice.value = false;
  rememberVoice(name);
}

// What the tutor will do with the settings as they stand, so nothing chosen in the sheet is hidden.
const choiceSummary = computed(() => {
  const toneText = tone.value === null ? null : typedTone.value || t(`web.talk.tone.${tone.value}`);
  return [
    scene.value ? topicLabel(scene.value) : null,
    toneText,
    voicePickable.value && voice.value ? voiceName(voice.value) : null,
  ]
    .filter(Boolean)
    .join(" · ");
});

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat(lang.value, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
}

async function load(): Promise<void> {
  try {
    history.value = await talkApi.history();
    if (history.value.limited) noticeText.value = t("web.talk.limitReached");
  } catch (err) {
    // An old link must not advertise a talk this person cannot start.
    if (err instanceof ApiError && err.code === "feature_locked") window.location.replace("/learn/");
    else loadFailed.value = true;
  }
}

function begin(): void {
  noticeText.value = null;
  stage.value = "call";
  practiceStep("talk", "started");
}

function finish(next: TalkDetail): void {
  practiceStep("talk", "finished");
  showReview(next);
}

function showReview(next: TalkDetail): void {
  detail.value = next;
  stage.value = "review";
}

function micDenied(): void {
  noticeText.value = t("web.talk.micDenied");
  stage.value = "setup";
}

async function backToSetup(): Promise<void> {
  stage.value = "setup";
  detail.value = null;
  await load();
}

async function open(id: string): Promise<void> {
  opening.value = id;
  try {
    showReview(await talkApi.detail(id));
  } catch {
    noticeText.value = t("web.common.error");
  } finally {
    opening.value = null;
  }
}

// The mic stays open between calls so iOS does not ask again, but never while nobody is talking.
function releaseMicWhenHidden(): void {
  if (document.visibilityState === "hidden" && stage.value !== "call") releaseMicStream();
}

onBeforeUnmount(() => {
  document.removeEventListener("visibilitychange", releaseMicWhenHidden);
  releaseMicStream();
});

// The bot's "Open the review" button links here with the call's id.
onMounted(async () => {
  document.addEventListener("visibilitychange", releaseMicWhenHidden);
  await load();
  const linked = new URLSearchParams(window.location.search).get("session");
  if (linked && history.value) await open(linked);
});
</script>
