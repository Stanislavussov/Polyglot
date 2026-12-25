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

    <template v-else-if="exercise.kind === 'order'">
      <!-- The line holds room for the whole sentence from the start: nothing under it moves while it fills. -->
      <div class="relative rounded-2xl border border-control-line p-3" role="group" :aria-label="t('web.rules.answer')">
        <div class="invisible flex flex-wrap gap-2" aria-hidden="true"><span v-for="tile in tiles" :key="tile.index" class="filter-chip !text-base">{{ tile.text }}</span></div>
        <div class="absolute inset-3 flex flex-wrap content-start gap-2" :lang="lang">
          <button v-for="tile in placed" :key="tile.index" type="button" class="filter-chip !text-base" :disabled="Boolean(verdict)" @click="takeBack(tile)">{{ tile.text }}</button>
        </div>
      </div>
      <div class="flex flex-wrap gap-2" role="group" :aria-labelledby="taskId" :lang="lang">
        <button v-for="tile in tiles" :key="tile.index" type="button" class="filter-chip !text-base" :disabled="Boolean(verdict) || placed.includes(tile)" @click="placed.push(tile)">{{ tile.text }}</button>
      </div>
    </template>

    <div v-else-if="exercise.kind === 'sort'" class="space-y-5">
      <fieldset v-for="{ item, index } in piles" :key="index" :disabled="Boolean(verdict)">
        <legend class="mb-2 text-xl font-semibold [overflow-wrap:anywhere]" :lang="lang">{{ item.text }}</legend>
        <div class="grid grid-cols-2 gap-2">
          <label v-for="(group, side) in exercise.groups" :key="group" :class="['choice min-w-0', { 'cursor-default': verdict }]">
            <!-- The tick takes the place of the circle, so the word beside it keeps its width. -->
            <input v-model="sorted[index]" type="radio" :name="`${taskId}-${index}`" :value="side" :class="verdict && item.group === side ? 'sr-only' : 'size-5 shrink-0 accent-primary'" />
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
      <button v-else type="submit" class="btn-primary" :disabled="!ready">{{ t("web.rules.check") }}</button>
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
import { type Exercise, grade, mixed, modelAnswer, type Verdict } from "@polyglot/core/study";
import { Check, Lightbulb } from "lucide-vue-next";
import { computed, nextTick, onMounted, ref, useId } from "vue";
import { t, lang as uiLang } from "../lib/i18n";
import type { ExerciseWords } from "../lib/rules-api";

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

interface Tile {
  text: string;
  index: number;
}

const taskId = useId();
const feedbackId = useId();
const heading = ref<HTMLElement | null>(null);
const feedback = ref<HTMLElement | null>(null);
const nextButton = ref<HTMLElement | null>(null);
// The page gives every question a component of its own (`:key`), so what is read here once does not change.
const { exercise } = props;
const seed = exercise.id;
const options = exercise.kind === "choose" ? mixed([exercise.answer, ...exercise.wrong], seed) : [];
const tiles: Tile[] = exercise.kind === "order" ? mixed(exercise.tiles.map((text, index) => ({ text, index })), seed) : [];
const piles = exercise.kind === "sort" ? mixed(exercise.items.map((item, index) => ({ item, index })), seed) : [];

const placed = ref<Tile[]>([]);
const sorted = ref<(number | undefined)[]>([]);
const marked = exercise.kind === "fix" ? (/\[([^\]]+)\]/.exec(exercise.prompt)?.[1] ?? "") : "";
const typed = ref(marked);
const given = ref("");
const verdict = ref<Verdict | null>(null);
const claimed = ref(false);
const reported = ref(false);
const failed = ref(false);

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

const answerNow = (): string => {
  if (exercise.kind === "order") return placed.value.map(({ text }) => text).join(" ");
  if (exercise.kind === "sort") return exercise.items.map((_, index) => sorted.value[index] ?? "").join("");
  return typed.value.trim();
};
const ready = computed(() => {
  if (exercise.kind === "order") return placed.value.length === tiles.length;
  if (exercise.kind === "sort") return exercise.items.every((_, index) => sorted.value[index] !== undefined);
  return typed.value.trim() !== "" && typed.value.trim() !== marked;
});

/** "Next" takes the place of "Check", and the next question that of this one: a double tap must not do both. */
const DOUBLE_TAP_MS = 350;
let changedAt = performance.now();
const tooSoon = (): boolean => performance.now() - changedAt < DOUBLE_TAP_MS;

async function settle(answer: string): Promise<void> {
  // The second tap of a double one lands on the option again and takes the focus with it.
  if (verdict.value) nextButton.value?.focus({ preventScroll: true });
  if (verdict.value || tooSoon()) return;
  given.value = answer;
  verdict.value = grade(props.lang, exercise, answer);
  changedAt = performance.now();
  emit("answered", answer);
  await nextTick();
  nextButton.value?.focus({ preventScroll: true });
  // On a phone the floating button and the dock would lie over it.
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  feedback.value?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
}
const choose = (option: string): Promise<void> => settle(option);
function check(): void {
  if (ready.value) void settle(answerNow());
}
function takeBack(tile: Tile): void {
  placed.value = placed.value.filter((other) => other !== tile);
}
function goOn(): void {
  if (!tooSoon()) emit("next");
  // Safari takes the focus from a button that is clicked.
  else nextButton.value?.focus({ preventScroll: true });
}

/** Shown as done at once, and taken back when it did not leave. */
async function send(kind: "mine" | "wrong", flag: typeof claimed): Promise<void> {
  flag.value = true;
  failed.value = false;
  try {
    await props.complain?.(kind, given.value);
  } catch {
    flag.value = false;
    failed.value = true;
  }
}
function claim(): void {
  // Counted at the learner's word, whether or not the message gets through.
  emit("claimed");
  void send("mine", claimed);
}
const report = (): Promise<void> => send("wrong", reported);

onMounted(() => heading.value?.focus({ preventScroll: true }));
</script>
