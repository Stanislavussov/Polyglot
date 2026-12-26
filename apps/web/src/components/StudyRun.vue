<template>
  <article class="card space-y-6">
    <TaskProgress :value="run.progress.value" :label="t('web.rules.progressLabel')" @close="emit('close')">
      <LangBadge :code="lang" />
    </TaskProgress>

    <template v-if="step.kind === 'exercise'">
      <p v-if="step.from === 'return'" class="text-base font-semibold">{{ lesson ? t("web.rules.warmUp", { title: run.back?.title ?? "" }) : run.back?.title }}</p>
      <p v-else-if="step.from === 'again'" class="text-base font-semibold">{{ t("web.rules.again") }}</p>
      <p v-else-if="run.restHere.value" class="text-sm text-ink-muted">{{ t("web.rules.pause") }}</p>
      <StudyExercise
        :key="run.at.value"
        :exercise="step.exercise"
        :words="step.words"
        :lang="lang"
        :complain="complain"
        @answered="run.answer"
        @claimed="run.claim"
        @next="next"
      />
    </template>

    <template v-else-if="step.kind === 'notice' && lesson?.notice">
      <StudyExercise :key="run.at.value" :exercise="asChoice(step.question)" :words="lesson" :lang="lang" :prompt-lang="lesson.inEnglish ? 'en' : uiLang" @next="next">
        <div class="group space-y-2">
          <p :id="hintId" class="text-sm text-ink-muted">{{ t("web.help.hint") }} <span class="sr-only group-has-[:focus-visible]:not-sr-only">{{ t("web.help.keys") }}</span></p>
          <p class="text-xl leading-relaxed" :lang="lang" v-bind="READABLE" :aria-describedby="hintId">{{ lesson.notice.text }}</p>
        </div>
      </StudyExercise>
    </template>

    <section v-else-if="step.kind === 'rule' && lesson" class="space-y-6">
      <h2 ref="heading" tabindex="-1" class="text-3xl font-semibold outline-none">{{ lesson.title }}</h2>
      <StudyRule :rule="lesson" :lang="lang" />
      <div class="page-action flex"><button type="button" class="btn-primary" @click="next">{{ t("web.rules.try") }}</button></div>
    </section>

    <section v-else-if="step.kind === 'own' && lesson" class="space-y-5">
      <h2 ref="heading" tabindex="-1" class="text-2xl font-semibold outline-none">{{ t("web.rules.own") }}</h2>
      <p :id="ownId" class="text-xl">{{ lesson.own.task }}</p>
      <textarea v-model="own" class="field !text-xl" rows="4" maxlength="600" :lang="lang" :readonly="compared" :aria-labelledby="ownId" />
      <div class="page-action flex flex-wrap gap-3">
        <button v-if="compared" type="button" class="btn-primary" @click="next">{{ t("web.rules.next") }}</button>
        <template v-else>
          <button type="button" class="btn-primary" :disabled="!own.trim()" @click="compare">{{ t("web.rules.ready") }}</button>
          <button type="button" class="btn-secondary" @click="next">{{ t("web.rules.skip") }}</button>
        </template>
      </div>
      <div v-if="compared" ref="samples" tabindex="-1" class="space-y-2 rounded-2xl bg-surface-muted px-4 py-3 outline-none">
        <h3 class="text-xl font-semibold">{{ t("web.rules.compare") }}</h3>
        <p v-for="sample in lesson.own.samples" :key="sample" class="text-xl" :lang="lang" v-bind="READABLE">{{ sample }}</p>
      </div>
    </section>

    <section v-else class="space-y-5">
      <h2 ref="heading" tabindex="-1" class="text-3xl font-semibold outline-none">{{ ending }}</h2>
      <p v-if="lesson && !lesson.mix" class="text-xl">{{ t("web.rules.comesBack") }}</p>
      <div class="page-action flex flex-wrap gap-3">
        <button type="button" class="btn-primary" @click="emit('more')">{{ t("web.rules.next") }}</button>
        <button type="button" class="btn-secondary" @click="emit('close')">{{ t("web.rules.today") }}</button>
      </div>
      <button v-if="own.trim() && canCheckText" type="button" class="filter-reset" @click="checking = true">{{ t("web.rules.checkText") }}</button>
    </section>

    <BottomSheet :open="checking" @close="checking = false">
      <template #title>{{ t("web.rules.checkText") }}</template>
      <GrammarCheck id="study-own" v-model:text="own" />
    </BottomSheet>
  </article>
</template>

<script setup lang="ts">
import type { Exercise } from "@polyglot/core/study";
import { computed, nextTick, onMounted, ref, useId, watch } from "vue";
import { t, lang as uiLang } from "../lib/i18n";
import { featureAccess } from "../lib/paid-features";
import { practiceStep } from "../lib/practice-log";
import { rulesApi, type StudyLesson, type TopicReturn } from "../lib/rules-api";
import { useStudyRun } from "../lib/use-study-run";
import { READABLE } from "../lib/word-help";
import BottomSheet from "./BottomSheet.vue";
import GrammarCheck from "./GrammarCheck.vue";
import LangBadge from "./LangBadge.vue";
import StudyExercise from "./StudyExercise.vue";
import StudyRule from "./StudyRule.vue";
import TaskProgress from "./TaskProgress.vue";

const props = defineProps<{ source: { lesson: StudyLesson } | { back: TopicReturn }; lang: string }>();
/** `more`: the next thing to do; `close`: back to the list. */
const emit = defineEmits<{ close: []; more: [] }>();

const lesson = "lesson" in props.source ? props.source.lesson : null;
const run = useStudyRun(props.lang, props.source, {
  lesson: (part, answers) => {
    if (lesson) rulesApi.saveLesson(lesson.id, part, answers);
  },
  back: (answers, claimed) => {
    if (run.back) rulesApi.saveBack(run.back, answers, claimed);
  },
});
const step = run.step;

const ownId = useId();
const hintId = useId();
const own = ref("");
const compared = ref(false);
const checking = ref(false);
const heading = ref<HTMLElement | null>(null);
const samples = ref<HTMLElement | null>(null);
const canCheckText = computed(() => featureAccess("grammar") === "ok");
const ending = computed(() => (lesson ? t("web.rules.can", { can: lesson.can }) : t("web.rules.returnDone")));

const asChoice = ({ id, ask, answer, wrong }: { id: string; ask: string; answer: string; wrong: string[] }): Exercise => ({ kind: "choose", id, reason: "", prompt: ask, answer, wrong });

async function complain(kind: "mine" | "wrong", answer: string): Promise<void> {
  const now = step.value;
  if (now.kind !== "exercise") return;
  const about = kind === "mine" ? "My answer fits too" : "Something is not right here";
  await rulesApi.complain(now.topicId, now.exercise, `${about}. ${now.topicId}#${now.exercise.id}. Answer: ${answer}`);
}

async function next(): Promise<void> {
  run.next();
  await nextTick();
  heading.value?.focus({ preventScroll: true });
  // A new screen is read from its top; on a phone the last one may have been scrolled far down.
  window.scrollTo({ top: 0 });
}
async function compare(): Promise<void> {
  compared.value = true;
  await nextTick();
  samples.value?.focus();
}

watch(() => step.value.kind, (kind) => {
  if (kind === "end") practiceStep("rules", "finished");
});
onMounted(() => practiceStep("rules", "started"));
</script>
