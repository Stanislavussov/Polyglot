<template>
  <form class="space-y-5" @submit.prevent="check">
    <div class="space-y-2">
      <h2 :id="taskId" ref="heading" tabindex="-1" class="text-base text-ink-muted outline-none">{{ task }}</h2>
      <!-- What the question is about, a text to read. -->
      <slot />
      <p v-if="words.choice && exercise.kind !== 'choose' && exercise.kind !== 'sort'" class="text-sm text-ink-muted">{{ words.choice }}</p>
    </div>

    <p v-if="prompt" class="text-2xl font-semibold [overflow-wrap:anywhere]" :lang="promptLang ?? lang">
      <template v-if="exercise.kind === 'fix'">{{ prompt.before }}<mark class="rounded bg-primary-soft px-1 text-primary-soft-fg">{{ prompt.marked }}</mark>{{ prompt.after }}</template>
      <template v-else>{{ prompt.before }}<template v-if="prompt.gap"><span class="inline-block w-16 border-b-2 border-current" aria-hidden="true">&nbsp;</span><span class="sr-only"> ({{ t("web.path.level.gap") }}) </span></template><span v-if="exercise.kind === 'form'" class="font-normal text-ink-muted"> ({{ exercise.base }})</span>{{ prompt.after }}</template>
    </p>
    <ul v-else-if="exercise.kind === 'join'" class="space-y-1 text-2xl font-semibold [overflow-wrap:anywhere]" :lang="lang">
      <li v-for="sentence in exercise.from" :key="sentence">{{ sentence }}</li>
    </ul>

    <div v-if="exercise.kind === 'choose'" class="grid gap-3" role="group" :aria-labelledby="taskId">
      <button
        v-for="option in options"
        :key="option"
        type="button"
        :class="['choice w-full !text-xl', { 'choice-on': verdict && option === exercise.answer, 'cursor-default': verdict }]"
        :aria-disabled="verdict ? true : undefined"
        :lang="lang"
        @click="choose(option)"
      >
        <span class="min-w-0 flex-1 [overflow-wrap:anywhere]">{{ option }}</span>
        <Check v-if="verdict && option === exercise.answer" class="size-5 shrink-0" aria-hidden="true" />
        <span v-else-if="verdict && option === given" class="shrink-0 text-sm text-ink-muted" :lang="uiLang">{{ t("web.rules.answer") }}</span>
      </button>
    </div>

    <SentenceTiles v-else-if="exercise.kind === 'order'" v-model="placed" :tiles="tiles" :lang="lang" :disabled="Boolean(verdict)" :task-id="taskId" />

    <div v-else-if="exercise.kind === 'sort'" class="space-y-5">
      <fieldset v-for="{ item, index } in piles" :key="index" :disabled="Boolean(verdict)">
        <legend class="mb-2 text-xl font-semibold [overflow-wrap:anywhere]" :lang="lang">{{ item.text }}</legend>
        <div class="grid grid-cols-2 gap-2">
          <label v-for="(group, side) in exercise.groups" :key="group" :class="['choice min-w-0', { 'cursor-default': verdict }]">
            <!-- The tick takes the place of the circle, so the word beside it keeps its width. -->
            <input type="radio" :name="`${taskId}-${index}`" :value="side" :checked="sorted[index] === side" @change="study.sort(index, side)" :class="verdict && item.group === side ? 'sr-only' : 'size-5 shrink-0 accent-primary'" />
            <template v-if="verdict && item.group === side"><Check class="size-5 shrink-0" aria-hidden="true" /><span class="sr-only">{{ t("web.rules.right") }}</span></template>
            <span class="min-w-0 flex-1 hyphens-auto [overflow-wrap:break-word]">{{ words.labels[group] }}</span>
          </label>
        </div>
      </fieldset>
    </div>

    <label v-else class="block space-y-2">
      <span v-if="exercise.kind === 'join' && exercise.start" class="block text-xl" :lang="lang">{{ exercise.start }} …</span>
      <span class="sr-only">{{ t("web.rules.answer") }}</span>
      <input
        v-model="typed"
        class="field !text-xl"
        type="text"
        maxlength="300"
        :lang="lang"
        :readonly="Boolean(verdict)"
        autocomplete="off"
        autocapitalize="off"
        autocorrect="off"
        spellcheck="false"
        enterkeyhint="done"
      />
    </label>

    <!-- What is said about the answer stands under the button: the button stays where the finger is. -->
    <div v-if="verdict || exercise.kind !== 'choose'" class="page-action flex flex-wrap gap-3">
      <button v-if="verdict" ref="nextButton" type="button" class="btn-primary" :aria-describedby="feedbackId" @click="goOn">{{ t("web.rules.next") }}</button>
      <button v-else type="submit" class="btn-primary" :disabled="!ready()">{{ t("web.rules.check") }}</button>
    </div>

    <div v-if="verdict" class="space-y-3">
      <div :id="feedbackId" ref="feedback" class="scroll-mb-4 max-md:scroll-mb-[calc(var(--dock-h,0px)+6rem)] space-y-2 rounded-2xl bg-surface-muted px-4 py-3 [overflow-wrap:anywhere]">
        <p class="flex items-center gap-2 text-xl font-semibold">
          <component :is="verdict === 'other' ? Lightbulb : Check" class="size-5 shrink-0 text-primary" aria-hidden="true" />
          {{ claimed ? t("web.rules.mineDone") : t(`web.rules.${verdict}`) }}
        </p>
        <p v-if="exercise.kind !== 'sort' && exercise.kind !== 'choose'" class="text-xl" :lang="lang">{{ shownAnswer }}</p>
        <p v-if="reason" class="text-base">{{ reason }}</p>
      </div>
      <div v-if="exercise.hash" class="flex flex-wrap gap-x-3">
        <button v-if="verdict === 'other' && !claimed" type="button" class="filter-reset" @click="claim">{{ t("web.rules.mine") }}</button>
        <button v-if="!reported" type="button" class="filter-reset" @click="report">{{ t("web.rules.wrongHere") }}</button>
        <p v-else role="status" class="flex min-h-11 items-center px-3 text-sm text-ink-muted">{{ t("web.rules.reported") }}</p>
      </div>
      <p v-if="failed" role="alert" class="text-sm text-danger">{{ t("web.common.error") }}</p>
    </div>
  </form>
</template>

<script setup lang="ts">
import { type Exercise, modelAnswer } from "@polyglot/core/study";
import { Check, Lightbulb } from "lucide-vue-next";
import { computed, nextTick, onMounted, ref, useId } from "vue";
import { createStudyExercise } from "../client/study-exercise";
import type { ExerciseWords } from "../lib/rules-types";
import { t, lang as uiLang } from "../vue/i18n";
import { fieldsOf, useScreen } from "../vue/use-screen";
import SentenceTiles from "./SentenceTiles.vue";

const props = defineProps<{
  /** Without a hash it is a question to a text: nothing to complain about by its version. */
  exercise: Exercise & { hash?: string };
  words: ExerciseWords;
  lang: string;
  /** The question itself is in another language than its options. */
  promptLang?: string;
  /** Sends a complaint; `answer` is what the learner gave. */
  complain?: (kind: "mine" | "wrong", answer: string) => Promise<void>;
}>();
const emit = defineEmits<{ answered: [answer: string]; claimed: []; next: [] }>();

const taskId = useId();
const feedbackId = useId();
const heading = ref<HTMLElement | null>(null);
const feedback = ref<HTMLElement | null>(null);
const nextButton = ref<HTMLElement | null>(null);
// The page gives every question a component of its own (`:key`), so what is read here once does not change.
const { exercise } = props;
const study = useScreen(createStudyExercise, {
  exercise,
  lang: props.lang,
  complain: props.complain,
  onAnswered: (answer) => emit("answered", answer),
  onClaimed: () => emit("claimed"),
  onNext: () => emit("next"),
});
const { options, tiles, piles, marked, ready, claim, report } = study;
const { sorted, given, verdict, claimed, reported, failed, ...written } = fieldsOf(study);
const placed = computed({ get: () => written.placed.value, set: study.place });
const typed = computed({ get: () => written.typed.value, set: study.type });

const task = computed(() => {
  if (props.promptLang) return t("web.rules.read");
  return exercise.kind === "join" && exercise.use ? t("web.rules.task.joinUse", { word: exercise.use }) : t(`web.rules.task.${exercise.kind}`);
});
const prompt = computed(() => {
  if (exercise.kind === "fix") {
    const [before = "", after = ""] = exercise.prompt.split(`[${marked}]`);
    return { before, marked, after, gap: false };
  }
  if (exercise.kind !== "choose" && exercise.kind !== "form") return null;
  const [before = "", after] = exercise.prompt.split("___");
  return { before, marked: "", after: after ?? "", gap: after !== undefined };
});
const reason = computed(() => props.words.reasons[exercise.reason] ?? "");
const shownAnswer = computed(() => modelAnswer(exercise));

const toNext = () => nextButton.value?.focus({ preventScroll: true });

async function showVerdict(): Promise<void> {
  await nextTick();
  toNext();
  // On a phone the floating button and the dock would lie over it.
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  feedback.value?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
}
function choose(option: string): void {
  if (study.choose(option)) void showVerdict();
  // The second tap of a double one lands on the option again and takes the focus with it.
  else toNext();
}
function check(): void {
  if (study.check()) void showVerdict();
}
function goOn(): void {
  // Safari takes the focus from a button that is clicked.
  if (!study.goOn()) toNext();
}

onMounted(() => heading.value?.focus({ preventScroll: true }));
</script>
