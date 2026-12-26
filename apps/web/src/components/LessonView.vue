<template>
  <section class="space-y-6 max-[379px]:space-y-4">
    <BackLink href="/learn/" :label="t('web.nav.learn')" />
    <h1 class="page-title">{{ t("web.lesson.title") }}</h1>

    <p v-if="locked" class="card text-ink-muted">{{ t("web.lesson.locked") }}</p>
    <p v-else-if="loadFailed" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
    <div v-else-if="!history" class="card"><MonsterLoader :label="t('web.common.loading')" /></div>

    <LessonRecorder v-else-if="stage === 'recording'" :recording="lesson.recording" @close="lesson.toSetup" />

    <TalkReview v-else-if="stage === 'review' && detail" :detail="detail" kind="lesson" @again="lesson.toSetup" />

    <template v-else>
      <p class="text-sm text-ink-muted">{{ t("web.lesson.intro") }}</p>
      <p v-if="noticeKey" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t(noticeKey) }}</p>
      <div v-if="history.lessonsLeft === 0" role="status" class="flex flex-wrap items-center gap-3 rounded-2xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">
        <span class="min-w-0 flex-1">{{ t(history.lessonLimit === 0 ? "web.lesson.planOnly" : "web.lesson.limitReached") }}</span>
        <a v-if="history.lessonLimit === 0" href="/plan/" class="btn-secondary shrink-0">{{ t("web.limit.seePlans") }}</a>
      </div>

      <form class="card space-y-5" @submit.prevent="lesson.begin">
        <div v-if="langOptions.length > 1">
          <label for="lesson-lang" class="mb-2 block text-sm text-ink-muted">{{ t("web.lesson.language") }}</label>
          <AppSelect id="lesson-lang" v-model="lang" :options="langOptions" />
        </div>

        <fieldset class="space-y-2">
          <legend id="lesson-source" class="mb-2 text-sm text-ink-muted">{{ t("web.lesson.sourceLegend") }}</legend>
          <div role="radiogroup" aria-labelledby="lesson-source" class="grid gap-2">
            <label v-for="option in SOURCES" :key="option.value" :class="['choice !items-start !py-3', lesson.offers(option.value) ? '' : 'cursor-not-allowed opacity-60']">
              <input v-model="source" type="radio" name="lesson-source" class="mt-0.5 size-5 shrink-0" :value="option.value" :disabled="!lesson.offers(option.value)" />
              <component :is="option.icon" class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
              <span class="min-w-0">
                <span class="block text-base font-semibold">{{ t(`web.lesson.source.${option.value}`) }}</span>
                <span class="block text-sm text-ink-muted">{{ t(`web.lesson.source.${option.value}Desc`) }}</span>
              </span>
            </label>
          </div>
          <p v-if="!lesson.offers('tab')" class="text-sm text-ink-muted">{{ t("web.lesson.shareUnavailable") }}</p>
        </fieldset>

        <ul class="space-y-2 text-base">
          <li class="flex items-start gap-3"><Info class="mt-0.5 size-5 shrink-0 text-ink-muted" aria-hidden="true" /><span class="min-w-0">{{ t(`web.lesson.hint.${source}`) }}</span></li>
          <li v-if="source !== 'mic'" class="flex items-start gap-3">
            <Headphones class="mt-0.5 size-5 shrink-0 text-ink-muted" aria-hidden="true" /><span class="min-w-0">{{ t("web.lesson.headphones") }}</span>
          </li>
        </ul>

        <div class="flex flex-wrap items-center gap-x-4 gap-y-2 max-md:contents">
          <div class="block-action max-md:mt-5">
            <button type="submit" class="btn-primary" :disabled="history.lessonsLeft === 0 || lesson.recording.get().phase === 'starting'">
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
            <button type="button" class="card flex w-full min-w-0 items-center gap-3 !p-4 text-left state-layer" :disabled="opening === item.id" @click="lesson.review(item.id)">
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
import { AppWindow, ChevronRight, CircleDot, Headphones, Info, Mic, PanelTop } from "lucide-vue-next";
import { computed, onBeforeUnmount, onMounted } from "vue";
import { createLesson } from "../client/lesson";
import type { LessonSource } from "../lib/lesson-types";
import { lang as interfaceLang, t } from "../vue/i18n";
import { languageName, settings } from "../vue/settings";
import { fieldsOf, useScreen } from "../vue/use-screen";
import AppSelect from "./AppSelect.vue";
import BackLink from "./BackLink.vue";
import LangFlag from "./LangFlag.vue";
import LessonRecorder from "./LessonRecorder.vue";
import MonsterLoader from "./MonsterLoader.vue";
import TalkReview from "./TalkReview.vue";

const SOURCES: { value: LessonSource; icon: typeof Mic }[] = [
  { value: "tab", icon: PanelTop },
  { value: "screen", icon: AppWindow },
  { value: "mic", icon: Mic },
];

const lesson = useScreen(createLesson);
const { history, locked, loadFailed, stage, detail, noticeKey, opening } = fieldsOf(lesson);
const source = computed({ get: () => lesson.get().source, set: lesson.chooseSource });
const lang = computed({ get: lesson.lang, set: lesson.chooseLang });
const langOptions = computed(() =>
  (settings.value?.learningLangs ?? []).map((code) => ({ value: code, label: languageName(code), lang: code })),
);

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat(interfaceLang.value, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
}

/** A reload or a closed tab ends the recording; the browser asks first. */
function guardUnload(event: BeforeUnloadEvent): void {
  if (lesson.recording.wouldBeLost()) event.preventDefault();
}
// The bot or a shared link may open a lesson's review by its id.
onMounted(() => {
  window.addEventListener("beforeunload", guardUnload);
  void lesson.open(new URLSearchParams(window.location.search).get("session"));
});
onBeforeUnmount(() => window.removeEventListener("beforeunload", guardUnload));
</script>
