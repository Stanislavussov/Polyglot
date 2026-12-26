<template>
  <section class="space-y-4">
    <BackLink href="/learn/games/" :label="t('web.learn.hub.group.play')" />
    <h1 class="page-title">{{ t("web.run.title") }}</h1>

    <div v-if="!english" class="card space-y-4">
      <p class="text-base">{{ t("web.run.onlyEnglish") }}</p>
      <a href="/settings/" class="btn-primary w-full sm:w-auto">{{ t("web.nav.settings") }}</a>
    </div>

    <RunStage
      v-else-if="phase === 'running' && sound"
      :key="game"
      :phrases="phrases"
      :languages="languages"
      :hint-lang="hintLang"
      :sound="sound"
      :sound-on="saved.sound"
      :hints="saved.bag.hint"
      :pace="pace"
      @started="started"
      @leave="leave"
      @end="end"
      @failed="fail"
      @tip="usedTip"
      @coins="earn"
      @spend="use"
      @met="remember"
      @sound="turnSound"
    />

    <div v-else class="card space-y-5">
      <template v-if="phase === 'done' && result">
        <div class="flex items-center gap-4">
          <MonsterFigure class="h-24 shrink-0" :monster="ownMonster" :face="result.won ? 'happy' : 'smile'" />
          <div class="min-w-0 space-y-1">
            <h2 ref="doneTitle" tabindex="-1" class="text-2xl font-semibold outline-none">{{ t(result.won ? "web.run.won" : "web.run.over") }}</h2>
            <p v-if="saved.best[level]" class="text-base font-semibold">{{ record ? t("web.run.record") : t("web.run.best", { count: saved.best[level] ?? 0 }) }}</p>
          </div>
        </div>
        <p class="text-base text-ink-muted">{{ t("web.run.result", { right: result.right, total: result.gates, streak: result.best, coins: result.coins }) }}</p>
        <div class="page-action">
          <button type="button" class="btn-primary max-sm:w-full" :disabled="topics.length === 0" @click="begin">{{ t("web.run.again") }}</button>
        </div>
        <GameNext game="run" language="en" />
        <GamePhrases :key="game" game="run" :missed="result.missed.map(shown)" :right="right.map(shown)" @listen="listen" />
      </template>
      <template v-else>
        <div class="flex items-center gap-4">
          <MonsterFigure class="h-20 shrink-0" :monster="ownMonster" face="smile" />
          <p class="min-w-0 text-base">{{ t("web.run.intro") }}</p>
        </div>
        <p class="text-base text-ink-muted">{{ t("web.run.controls") }}</p>
      </template>

      <button type="button" class="btn-secondary max-sm:w-full" @click="shopping = true">
        <Coins class="size-5" aria-hidden="true" />{{ t("web.run.shop.open", { count: saved.coins }) }}
      </button>
      <RunShop :open="shopping" :wallet="saved" :three-lives="saved.threeLives" @buy="purchase" @close="shopping = false" />

      <div class="space-y-2">
        <p class="text-base font-medium">{{ t("web.run.topics") }}</p>
        <AppChecks
          :label="t('web.run.topics')"
          :model-value="topics"
          :options="topicOptions"
          :all-label="t('web.run.topics.all')"
          :none-label="t('web.run.topics.none')"
          @update:model-value="pickTopics"
        />
      </div>
      <GameLevel :levels="RUN_LEVELS" :model-value="level" @update:model-value="change({ level: $event })" />
      <div>
        <label class="flex min-h-11 cursor-pointer items-center justify-between gap-4">
          <span class="min-w-0 text-base">{{ t("web.feed.calm") }}</span>
          <input type="checkbox" role="switch" class="switch" :checked="calm" @change="change({ calm: checked($event) })" />
        </label>
        <label class="flex min-h-11 cursor-pointer items-center justify-between gap-4 py-1">
          <span class="min-w-0">
            <span class="block text-base">{{ t("web.games.threeLives") }}</span>
            <span class="mt-1 block text-sm text-ink-muted">{{ t("web.games.threeLivesHint") }}</span>
            <span v-if="lifeKept" class="mt-1 block text-sm text-ink-muted">{{ t("web.run.shop.life.kept", { count: saved.bag.life }) }}</span>
          </span>
          <input type="checkbox" role="switch" class="switch" :checked="saved.threeLives" @change="change({ threeLives: checked($event) })" />
        </label>
        <label class="flex min-h-11 cursor-pointer items-center justify-between gap-4">
          <span class="min-w-0 text-base">{{ t("web.run.sound") }}</span>
          <input type="checkbox" role="switch" class="switch" :checked="saved.sound" @change="turnSound(checked($event))" />
        </label>
        <label v-if="saved.sound" class="flex min-h-11 cursor-pointer items-center justify-between gap-4">
          <span class="min-w-0 text-base">{{ t("web.run.voice") }}</span>
          <input type="checkbox" role="switch" class="switch" :checked="saved.voice" @change="change({ voice: checked($event) })" />
        </label>
      </div>
      <p v-if="phase === 'failed'" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.run.failed") }}</p>
      <div class="flex flex-wrap gap-2">
        <div v-if="phase !== 'done'" class="page-action max-sm:w-full">
          <button ref="play" type="button" class="btn-primary max-sm:w-full" :disabled="topics.length === 0" @click="begin">{{ t("web.run.start") }}</button>
        </div>
        <a href="/monster/" class="btn-secondary max-sm:w-full">{{ t("web.monster.title") }}</a>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { Coins } from "lucide-vue-next";
import { computed, nextTick, onBeforeUnmount, ref, shallowRef } from "vue";
import { gameLevel } from "../lib/game-level";
import { lang, t } from "../lib/i18n";
import { loadPart } from "../lib/load-part";
import { ownMonster } from "../lib/own-monster";
import type { RunResult } from "../lib/phrase-run/engine";
import { fullPhrase, phrasesFor, RUN_LEVELS, RUN_TOPICS, type RunPhrase, type RunTopic } from "@polyglot/core/run-phrases";
import { type BagItem, buy, FIRST_BAG, type ShopItem, spend } from "../lib/phrase-run/shop";
import { RunSound } from "../lib/phrase-run/sound";
import { loadRun, remembered, type RunSettings, saveRun } from "../lib/phrase-run/store";
import { practiceStep } from "../lib/practice-log";
import { settings } from "../lib/settings-store";
import type { PlayedPhrase } from "../lib/use-game-phrases";
import AppChecks from "./AppChecks.vue";
import BackLink from "./BackLink.vue";
import GameLevel from "./GameLevel.vue";
import GameNext from "./GameNext.vue";
import GamePhrases from "./GamePhrases.vue";
import MonsterFigure from "./MonsterFigure.vue";
import RunShop from "./RunShop.vue";
import RunStage from "./RunStage.vue";

/** Two views of nature follow each city, so this many places on is the next city. */
const PLACES_PER_RUN = 4;

const languages = computed(() => settings.value?.learningLangs ?? []);
const english = computed(() => languages.value.includes("en"));
const hintLang = computed(() => settings.value?.nativeLang ?? lang.value);

const saved = shallowRef(loadRun());
const level = computed(() => saved.value.level ?? gameLevel(RUN_LEVELS, settings.value?.levels?.en));
const calm = computed(() => saved.value.calm ?? window.matchMedia("(prefers-reduced-motion: reduce)").matches);
const checked = (event: Event): boolean => (event.target as HTMLInputElement).checked;
function change(patch: Partial<RunSettings>): void {
  saved.value = { ...saved.value, ...patch };
  saveRun(saved.value);
}

/** Shown under each topic: a name such as "collocations" says little to many learners. */
const TOPIC_EXAMPLES: Readonly<Record<RunTopic, string>> = {
  sentence: "take an umbrella",
  phrasal: "give up, look after",
  irregular: "go, went, gone",
  collocation: "make a decision",
  preposition: "good at, depend on",
  idiom: "a piece of cake",
  confusing: "lend, borrow",
  grammar: "if I had time",
};
/** Where the usual example is from a later level. */
const FIRST_EXAMPLES: Partial<Record<RunTopic, string>> = {
  sentence: "drink water",
  phrasal: "get up, sit down",
  collocation: "have lunch",
  preposition: "at home, in May",
  idiom: "see you later",
  confusing: "this, these",
  grammar: "she likes",
};
const exampleOf = (topic: RunTopic): string =>
  (level.value === "A1" ? FIRST_EXAMPLES[topic] : undefined) ?? TOPIC_EXAMPLES[topic];
const topicOptions = computed(() =>
  RUN_TOPICS.map((value) => ({ value, label: t(`web.run.topic.${value}`), example: exampleOf(value), exampleLang: "en" })),
);
const topics = computed(() => RUN_TOPICS.filter((topic) => !saved.value.skipped.includes(topic)));
const pickTopics = (picked: readonly RunTopic[]): void =>
  change({ skipped: RUN_TOPICS.filter((topic) => !picked.includes(topic)) });

const shopping = ref(false);
function purchase(item: ShopItem): void {
  const { coins, bag, trail } = saved.value;
  const after = buy({ coins, bag, trail }, item);
  if (after) change(after);
}
/** Paid for and out of the shop's sight: say where they are. Not of the one everybody begins with. */
const lifeKept = computed(() => !saved.value.threeLives && saved.value.bag.life > FIRST_BAG.life);
const earn = (count: number): void => change({ coins: saved.value.coins + count });
const use = (item: BagItem): void => change({ bag: spend(saved.value.bag, item) });

const phase = ref<"intro" | "running" | "done" | "failed">("intro");
const game = ref(0);
const phrases = shallowRef<readonly RunPhrase[]>([]);
const sound = shallowRef<RunSound | null>(null);
const pace = shallowRef({
  calm: false,
  teach: false,
  threeLives: false,
  stackTips: 0,
  dashTips: 0,
  start: 0,
  met: [] as readonly string[],
  missed: [] as readonly string[],
  spare: false,
  shield: false,
  trail: 0,
});
const result = shallowRef<RunResult | null>(null);
const record = ref(false);
/** Finished in this run, by id. */
const finished = new Set<string>();
const right = computed(() => {
  const missed = new Set(result.value?.missed.map(({ id }) => id));
  return result.value ? phrases.value.filter(({ id }) => finished.has(id) && !missed.has(id)) : [];
});

function shown(phrase: RunPhrase): PlayedPhrase {
  const text = phrase.hints[hintLang.value];
  return {
    id: phrase.id,
    text: fullPhrase(phrase),
    ...(text ? { meaning: { lang: hintLang.value, text } } : {}),
    savable: Boolean(text),
  };
}
const play = ref<HTMLElement | null>(null);
const doneTitle = ref<HTMLElement | null>(null);

async function begin(): Promise<void> {
  sound.value?.close();
  // Before the first wait: a phone lets sound out only from inside the tap.
  sound.value = new RunSound(saved.value.voice, saved.value.sound);
  const { taught, stackTips, dashTips, runs, met, missed, threeLives, bag, trail } = saved.value;
  try {
    const all = (await loadPart("run-phrases", () => import("@polyglot/core/run-phrases.json")))
      .default as unknown as readonly RunPhrase[];
    phrases.value = phrasesFor(all, level.value, topics.value);
  } catch {
    fail();
    return;
  }
  pace.value = {
    calm: calm.value,
    teach: !taught,
    threeLives,
    stackTips,
    dashTips,
    start: runs * PLACES_PER_RUN,
    met,
    missed,
    spare: bag.life > 0,
    shield: bag.shield > 0,
    trail,
  };
  finished.clear();
  game.value += 1;
  phase.value = "running";
}

/** Counted only now: a run that never opened must not use up the lessons of the first one. */
function started(): void {
  change({ taught: true, runs: saved.value.runs + 1 });
  practiceStep("run", "started");
}

function turnSound(on: boolean): void {
  change({ sound: on });
  sound.value?.turn(on);
}

function usedTip(name: "stackTips" | "dashTips"): void {
  change({ [name]: Math.max(0, saved.value[name] - 1) });
}

/** At once, not at the end: a run left halfway counts too. */
function remember(phraseId: string, right: boolean): void {
  finished.add(phraseId);
  change(remembered(saved.value, phraseId, right));
}

async function end(outcome: RunResult): Promise<void> {
  const { best } = saved.value;
  record.value = outcome.right > (best[level.value] ?? 0);
  if (record.value) change({ best: { ...best, [level.value]: outcome.right } });
  result.value = outcome;
  phase.value = "done";
  practiceStep("run", "finished");
  await nextTick();
  doneTitle.value?.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}

function fail(): void {
  sound.value?.hush();
  phase.value = "failed";
}

async function leave(): Promise<void> {
  sound.value?.hush();
  phase.value = "intro";
  await nextTick();
  play.value?.focus({ preventScroll: true });
}

const listen = (phraseId: string): void => sound.value?.sayNow(phraseId);
onBeforeUnmount(() => sound.value?.close());
</script>
