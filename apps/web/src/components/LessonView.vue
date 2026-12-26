<template>
  <section class="space-y-6">
    <BackLink href="/learn/" :label="t('web.nav.learn')" />
    <h1 class="page-title">{{ t("web.lesson.title") }}</h1>

    <p v-if="locked" class="card text-ink-muted">{{ t("web.lesson.locked") }}</p>
    <p v-else-if="loadFailed" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
    <div v-else-if="!history" class="card"><MonsterLoader :label="t('web.common.loading')" /></div>

    <LessonRecorder v-else-if="stage === 'recording'" :recording="recording" @close="backToSetup" />

    <TalkReview v-else-if="stage === 'review' && detail" :detail="detail" kind="lesson" @again="backToSetup" />

    <template v-else>
      <p class="text-base text-ink-muted">{{ t("web.lesson.intro") }}</p>
      <p v-if="noticeText" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ noticeText }}</p>
      <div v-if="history.lessonsLeft === 0" role="status" class="flex flex-wrap items-center gap-3 rounded-2xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">
        <span class="min-w-0 flex-1">{{ t(history.lessonLimit === 0 ? "web.lesson.planOnly" : "web.lesson.limitReached") }}</span>
        <a v-if="history.lessonLimit === 0" href="/plan/" class="btn-secondary shrink-0">{{ t("web.limit.seePlans") }}</a>
      </div>

      <form class="card space-y-5" @submit.prevent="begin">
        <div v-if="langOptions.length > 1">
          <label for="lesson-lang" class="mb-2 block text-sm text-ink-muted">{{ t("web.lesson.language") }}</label>
          <AppSelect id="lesson-lang" v-model="lessonLang" :options="langOptions" />
        </div>

        <fieldset class="space-y-2">
          <legend id="lesson-source" class="mb-2 text-sm text-ink-muted">{{ t("web.lesson.sourceLegend") }}</legend>
          <div role="radiogroup" aria-labelledby="lesson-source" class="grid gap-2">
            <label v-for="option in SOURCES" :key="option.value" :class="['choice !items-start !py-3', offered(option.value) ? '' : 'cursor-not-allowed opacity-60']">
              <input v-model="source" type="radio" name="lesson-source" class="mt-0.5 size-5 shrink-0" :value="option.value" :disabled="!offered(option.value)" />
              <component :is="option.icon" class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
              <span class="min-w-0">
                <span class="block text-base font-semibold">{{ t(`web.lesson.source.${option.value}`) }}</span>
                <span class="block text-sm text-ink-muted">{{ t(`web.lesson.source.${option.value}Desc`) }}</span>
              </span>
            </label>
          </div>
          <p v-if="!shareAudio" class="text-sm text-ink-muted">{{ t("web.lesson.shareUnavailable") }}</p>
        </fieldset>

        <ul class="space-y-2 text-base">
          <li class="flex items-start gap-3"><Users class="mt-0.5 size-5 shrink-0 text-ink-muted" aria-hidden="true" /><span class="min-w-0">{{ t("web.lesson.askOthers") }}</span></li>
          <li class="flex items-start gap-3"><Info class="mt-0.5 size-5 shrink-0 text-ink-muted" aria-hidden="true" /><span class="min-w-0">{{ t(`web.lesson.hint.${source}`) }}</span></li>
          <li v-if="source !== 'mic'" class="flex items-start gap-3">
            <Headphones class="mt-0.5 size-5 shrink-0 text-ink-muted" aria-hidden="true" /><span class="min-w-0">{{ t("web.lesson.headphones") }}</span>
          </li>
        </ul>

        <div class="flex flex-wrap items-center gap-x-4 gap-y-2 max-md:contents">
          <div class="block-action max-md:mt-5">
            <button type="submit" class="btn-primary" :disabled="history.lessonsLeft === 0 || recording.phase.value === 'starting'">
              <CircleDot class="size-4" aria-hidden="true" />{{ t("web.lesson.start") }}
            </button>
          </div>
          <p v-if="history.lessonsLeft && history.lessonLimit" class="min-w-0 text-sm text-ink-muted max-md:mt-3">
            {{ t("web.lesson.left", { left: history.lessonsLeft, limit: history.lessonLimit, minutes: history.maxLessonMin }) }}
          </p>
        </div>
      </form>

      <section class="space-y-3">
        <h2 class="text-2xl font-semibold">{{ t("web.lesson.history") }}</h2>
        <p v-if="history.items.length === 0" class="text-ink-muted">{{ t("web.lesson.historyEmpty") }}</p>
        <ul v-else class="space-y-3">
          <li v-for="item in history.items" :key="item.id">
            <button type="button" class="card flex w-full min-w-0 items-center gap-3 !p-4 text-left state-layer" :disabled="opening === item.id" @click="open(item.id)">
              <LangFlag :code="item.lang" class="shrink-0" />
              <span class="min-w-0 flex-1">
                <span class="block truncate text-base font-semibold">{{ formatDate(item.startedAt) }}</span>
                <span v-if="item.mistakeCount > 0" class="block text-sm text-ink-muted">{{ t("web.talk.historyMistakes", { count: item.mistakeCount }) }}</span>
              </span>
              <ChevronRight class="size-5 shrink-0 text-ink-muted" aria-hidden="true" />
            </button>
          </li>
        </ul>
      </section>
    </template>
  </section>
</template>

<script setup lang="ts">
import { AppWindow, ChevronRight, CircleDot, Headphones, Info, Mic, PanelTop, Users } from "lucide-vue-next";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { ApiError } from "../lib/api";
import { lang, t } from "../lib/i18n";
import { practiceStep } from "../lib/practice-log";
import { type LessonHistory, lessonApi } from "../lib/lesson-api";
import { canShareAudio, type LessonSource } from "../lib/lesson-capture";
import { languageName, settings } from "../lib/settings-store";
import type { TalkDetail } from "../lib/talk-api";
import { useLessonRecording } from "../lib/use-lesson-recording";
import AppSelect from "./AppSelect.vue";
import BackLink from "./BackLink.vue";
import LangFlag from "./LangFlag.vue";
import LessonRecorder from "./LessonRecorder.vue";
import MonsterLoader from "./MonsterLoader.vue";
import TalkReview from "./TalkReview.vue";

const SOURCE_KEY = "lesson.source";

const SOURCES: { value: LessonSource; icon: typeof Mic }[] = [
  { value: "tab", icon: PanelTop },
  { value: "screen", icon: AppWindow },
  { value: "mic", icon: Mic },
];

const history = ref<LessonHistory | null>(null);
const locked = ref(false);
const loadFailed = ref(false);
const stage = ref<"setup" | "recording" | "review">("setup");
const detail = ref<TalkDetail | null>(null);
const noticeText = ref<string | null>(null);
const opening = ref<string | null>(null);

const recording = useLessonRecording((next) => {
  practiceStep("lesson", "finished");
  showReview(next);
});

const shareAudio = canShareAudio(navigator as Navigator & { userAgentData?: { mobile?: boolean } });
function offered(value: LessonSource): boolean {
  return value === "mic" || shareAudio;
}

// Where the last lesson was, on this device: most learners always use the same place.
function storedSource(): LessonSource {
  try {
    const saved = localStorage.getItem(SOURCE_KEY);
    if ((saved === "tab" || saved === "screen" || saved === "mic") && offered(saved)) return saved;
  } catch {
    // Storage off: the default below.
  }
  return shareAudio ? "tab" : "mic";
}
const source = ref<LessonSource>(storedSource());
watch(source, (value) => {
  try {
    localStorage.setItem(SOURCE_KEY, value);
  } catch {
    // Storage off: the choice lasts this visit.
  }
});

const learningLangs = computed(() => settings.value?.learningLangs ?? []);
const langOptions = computed(() =>
  learningLangs.value.map((code) => ({ value: code, label: languageName(code), lang: code })),
);
const chosenLang = ref<string | undefined>(undefined);
const lessonLang = computed<string | undefined>({
  get: () => {
    const candidates = [chosenLang.value, history.value?.items[0]?.lang, learningLangs.value[0]];
    return candidates.find((code) => code !== undefined && learningLangs.value.includes(code));
  },
  set: (code) => {
    chosenLang.value = code;
  },
});

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat(lang.value, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
}

async function load(): Promise<void> {
  try {
    history.value = await lessonApi.history();
  } catch (err) {
    if (err instanceof ApiError && err.code === "feature_locked") locked.value = true;
    else loadFailed.value = true;
  }
}

async function begin(): Promise<void> {
  noticeText.value = null;
  const failed = await recording.start(source.value, lessonLang.value, (history.value?.maxLessonMin ?? 60) * 60_000);
  if (failed === "lesson_limit") {
    await load();
    return;
  }
  if (failed) {
    noticeText.value = t(failed === "failed" ? "web.common.error" : `web.lesson.error.${failed}`);
    return;
  }
  stage.value = "recording";
  practiceStep("lesson", "started");
  askToNotify();
}

function showReview(next: TalkDetail): void {
  detail.value = next;
  stage.value = "review";
}

async function backToSetup(): Promise<void> {
  stage.value = "setup";
  detail.value = null;
  await load();
}

async function open(id: string): Promise<void> {
  opening.value = id;
  try {
    showReview(await lessonApi.detail(id));
  } catch {
    noticeText.value = t("web.common.error");
  } finally {
    opening.value = null;
  }
}

// The learner sits in the lesson's own tab, not here: a warning on this page alone would go unseen.
// The tab's title says it, and so does a system notification where the learner allowed them.
function askToNotify(): void {
  if (typeof Notification === "undefined" || Notification.permission !== "default") return;
  void Notification.requestPermission().catch(() => undefined);
}

let pageTitle = document.title;
const notified = new Set<string>();
const firstWarning = computed(() => {
  const [track, kind] = Object.entries(recording.warnings.value)[0] ?? [];
  return track && kind ? `web.lesson.warn.${track}.${kind}` : null;
});

function showWarningAway(key: string | null): void {
  if (key === null || !document.hidden) {
    if (document.title !== pageTitle) document.title = pageTitle;
    if (key === null) notified.clear();
    return;
  }
  if (document.title === pageTitle) pageTitle = document.title;
  document.title = t("web.lesson.titleWarn");
  if (notified.has(key) || typeof Notification === "undefined" || Notification.permission !== "granted") return;
  notified.add(key);
  try {
    new Notification(t("web.lesson.titleWarn"), { body: t(key), tag: "lesson-warning" });
  } catch {
    // Some browsers allow notifications only from the service worker: the tab's title still says it.
  }
}

watch(firstWarning, showWarningAway);
function onVisibility(): void {
  showWarningAway(firstWarning.value);
}

// The bot or a shared link may open a lesson's review by its id.
onMounted(async () => {
  document.addEventListener("visibilitychange", onVisibility);
  await load();
  const linked = new URLSearchParams(window.location.search).get("session");
  if (linked && history.value) await open(linked);
});

onBeforeUnmount(() => {
  document.removeEventListener("visibilitychange", onVisibility);
  document.title = pageTitle;
});
</script>
