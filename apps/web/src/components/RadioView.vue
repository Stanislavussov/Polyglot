<template>
  <section class="space-y-4">
    <BackLink href="/learn/games/" :label="t('web.learn.hub.group.play')" />
    <h1 class="page-title">{{ t("web.learn.hub.radio.title") }}</h1>

    <div v-if="settings && !english" class="card space-y-4">
      <p class="text-base">{{ t("web.run.onlyEnglish") }}</p>
      <a href="/settings/" class="btn-primary w-full sm:w-auto">{{ t("web.nav.settings") }}</a>
    </div>

    <div v-else-if="wave" class="game-type card game space-y-4">
      <div class="flex items-center justify-between gap-4">
        <StepProgress :current="index + 1" :total="waves.length" />
        <button type="button" role="switch" :aria-checked="saved.sound" class="btn-icon shrink-0" :aria-label="t('web.run.sound')" :title="t('web.run.sound')" @click="turnSound(!saved.sound)">
          <component :is="saved.sound ? Volume2 : VolumeX" class="size-5" aria-hidden="true" />
        </button>
      </div>

      <div :class="['table', { seeking: stage === 'seek' }]">
        <div v-if="stage === 'seek'" id="radio-clue" ref="clue" class="clue wanted min-w-0 scroll-mt-16">
          <p class="text-base">{{ t(meaning ? "web.radio.seek" : "web.radio.seek.word", { count: wave.voices.length }) }}</p>
          <h2 :lang="meaning?.lang ?? 'en'" class="break-words text-2xl font-bold">{{ meaning?.text ?? keyWord(wave.words) }}</h2>
        </div>

        <RadioSet ref="radio" class="set" :at="at" :near="near" :status="status" :readout="readout" :spots="spots" described-by="radio-clue" :tuning="stage === 'seek'" @tune="tune">
          <template v-if="!mute" #default><div class="flex flex-wrap justify-center gap-2">
            <button type="button" class="btn-secondary flex-1 !px-3" @click="hear()"><Volume2 class="size-4 shrink-0" aria-hidden="true" />{{ t("web.audio.listen") }}</button>
            <button type="button" class="btn-secondary flex-1 !px-3" @click="hear(true)"><Turtle class="size-4 shrink-0" aria-hidden="true" />{{ t("web.radio.slow") }}</button>
          </div></template>
        </RadioSet>

        <div v-if="stage === 'seek'" class="act page-action">
          <button type="button" class="btn-primary w-full sm:w-auto" :disabled="!canIntercept" @click="intercept">{{ t("web.radio.intercept") }}</button>
        </div>

        <form v-else-if="stage === 'build'" class="min-w-0 space-y-4" @submit.prevent="check">
          <div class="space-y-2">
            <h2 id="radio-task" ref="heading" tabindex="-1" class="scroll-mt-20 text-xl font-semibold outline-none">{{ t(mute ? "web.radio.ask.mute" : "web.radio.ask") }}</h2>
            <p v-if="noClip" role="alert" class="text-sm text-danger">{{ t("web.radio.noClip") }}</p>
            <!-- What was looked for on the air is what is put together now. -->
            <p v-if="meaning" :lang="meaning.lang" class="wanted break-words text-xl font-bold">{{ meaning.text }}</p>
          </div>
          <SentenceTiles :key="index" :model-value="placed" :tiles="wave.tiles" lang="en" task-id="radio-task" :wrong="wrong" @update:model-value="place" />
          <!-- The height of two lines is held, so the buttons stay where the finger left them. -->
          <p role="status" class="flex min-h-12 items-center text-base">{{ hint }}</p>
          <div class="page-action flex flex-wrap gap-2">
            <button type="submit" class="btn-primary flex-1" :disabled="placed.length === 0">{{ t("web.rules.check") }}</button>
            <button type="button" class="btn-secondary" @click="giveUp">{{ t("web.radio.show") }}</button>
          </div>
        </form>

        <div v-else class="min-w-0 space-y-4">
          <!-- A caught phrase is seen at a glance: colour, tick and size together. An opened answer stays plain. -->
          <div :class="['space-y-2 rounded-3xl p-4', shown ? 'bg-surface-muted' : 'solved bg-hue-green-soft']">
            <p v-if="shown" class="text-base text-ink-muted">{{ t("web.radio.shown") }}</p>
            <p v-else class="flex items-center gap-3 text-2xl font-bold text-hue-green">
              <span class="tick grid size-11 shrink-0 place-items-center rounded-full bg-hue-green text-hue-green-soft"><Check class="size-7" :stroke-width="3" aria-hidden="true" /></span>
              {{ t("web.snake.solved") }}
            </p>
            <h2 ref="heading" tabindex="-1" lang="en" class="scroll-mt-40 break-words text-2xl font-semibold outline-none">{{ said }}</h2>
            <p v-if="meaning" :lang="meaning.lang" class="break-words text-base">{{ meaning.text }}</p>
          </div>
          <div class="space-y-2">
            <p id="radio-words" class="text-base text-ink-muted">{{ t("web.radio.words") }}</p>
            <div class="flex flex-wrap gap-2" role="group" aria-labelledby="radio-words">
              <button
                v-for="word in new Set(wave.words)"
                :key="word"
                type="button"
                class="filter-chip !text-base"
                :aria-pressed="words.saved.value.has(word)"
                :aria-label="`${t(words.saved.value.has(word) ? 'web.translate.saved' : 'web.translate.save')}: ${word}`"
                @click="keep(word)"
              >
                <span lang="en">{{ word }}</span>
                <component :is="words.saved.value.has(word) ? Check : BookmarkPlus" class="size-4 shrink-0" aria-hidden="true" />
              </button>
            </div>
            <template v-if="failedWord">
              <LimitNotice v-if="words.limit.value" :reset-at="words.limit.value.resetAt" />
              <p v-else role="alert" class="text-sm text-danger">{{ failedWord }}: {{ t("web.common.error") }}</p>
            </template>
          </div>
          <div class="page-action">
            <button type="button" class="btn-primary w-full sm:w-auto" @click="goOn">{{ t(index === waves.length - 1 ? "web.welcome.finish" : "web.radio.next") }}</button>
          </div>
        </div>
      </div>
    </div>

    <div v-else class="card space-y-5">
      <template v-if="phase === 'done'">
        <div class="flex items-center gap-4">
          <MonsterFigure class="h-20 shrink-0" :monster="ownMonster" face="happy" />
          <h2 ref="heading" tabindex="-1" class="min-w-0 text-2xl font-semibold outline-none">{{ t("web.radio.done") }}</h2>
        </div>
        <GamePhrases :key="game" game="radio" :missed="played(false)" :right="played(true)" @listen="sound?.say($event)" />
      </template>
      <template v-else>
        <p class="flex items-center gap-3 text-base font-semibold"><Volume2 class="size-5 shrink-0" aria-hidden="true" />{{ t("web.radio.needsSound") }}</p>
        <p class="text-base">{{ t("web.radio.intro") }}</p>
      </template>

      <GameLevel :levels="RUN_LEVELS" :model-value="level" @update:model-value="change({ level: $event })" />
      <label class="flex min-h-11 cursor-pointer items-center justify-between gap-4">
        <span class="min-w-0 text-base">{{ t("web.run.sound") }}</span>
        <input type="checkbox" role="switch" class="switch" :checked="saved.sound" @change="change({ sound: ($event.target as HTMLInputElement).checked })" />
      </label>
      <p v-if="phase === 'failed'" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.slope.failed") }}</p>
      <div class="page-action">
        <button type="button" class="btn-primary w-full sm:w-auto" @click="begin">{{ t(phase === "done" ? "web.snake.again" : "web.radio.start") }}</button>
      </div>
      <GameNext v-if="phase === 'done'" game="radio" language="en" />
    </div>
  </section>
</template>

<script setup lang="ts">
import { fullPhrase, phrasesFor, phraseWords, RUN_LEVELS, RUN_TOPICS, type RunPhrase } from "@polyglot/core/run-phrases";
import { BookmarkPlus, Check, Turtle, Volume2, VolumeX } from "lucide-vue-next";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef } from "vue";
import { gameLevel } from "../lib/game-level";
import { haptic } from "../lib/haptics";
import { lang, t } from "../lib/i18n";
import { dayOf, remember } from "../lib/kids-memory";
import { learnApi } from "../lib/learn-api";
import { loadPart } from "../lib/load-part";
import { ownMonster } from "../lib/own-monster";
import { practiceStep } from "../lib/practice-log";
import {
  DIAL,
  dealWaves,
  glimpse,
  judge,
  keyWord,
  signalOf,
  type Tile,
  tunedTo,
  type Verdict,
  type Wave,
} from "../lib/radio/radio";
import { RadioSound } from "../lib/radio/sound";
import { loadRadio, type RadioSettings, saveRadio } from "../lib/radio/store";
import { settings } from "../lib/settings-store";
import type { PlayedPhrase } from "../lib/use-game-phrases";
import { useSaves } from "../lib/use-saves";
import BackLink from "./BackLink.vue";
import GameLevel from "./GameLevel.vue";
import GameNext from "./GameNext.vue";
import GamePhrases from "./GamePhrases.vue";
import LimitNotice from "./LimitNotice.vue";
import MonsterFigure from "./MonsterFigure.vue";
import RadioSet from "./RadioSet.vue";
import SentenceTiles, { type SentenceTile } from "./SentenceTiles.vue";
import StepProgress from "./StepProgress.vue";

const english = computed(() => settings.value?.learningLangs.includes("en") ?? false);
const saved = shallowRef(loadRadio());
const level = computed(() => saved.value.level ?? gameLevel(RUN_LEVELS, settings.value?.levels?.en));
function change(patch: Partial<RadioSettings>): void {
  saved.value = { ...saved.value, ...patch };
  saveRadio(saved.value);
}

const phase = ref<"intro" | "playing" | "done" | "failed">("intro");
const stage = ref<"seek" | "build" | "caught">("seek");
const game = ref(0);
const waves = shallowRef<readonly Wave[]>([]);
const index = ref(0);
const wave = computed(() => (phase.value === "playing" ? waves.value[index.value] : undefined));
const at = ref<number>(DIAL.middle);
const tuned = computed(() => tunedTo(wave.value?.voices ?? [], at.value));
const near = computed(() => tuned.value.near);
/** Whom the needle stands by, however faint. */
const voice = computed(() => tuned.value.voice);
const signal = computed(() => signalOf(near.value));
/** Voices of this wave made out so far, by their place on the dial. */
const met = shallowRef<ReadonlySet<number>>(new Set());
/** Everyone in this game who was taken for the wanted voice. */
const mistaken = shallowRef<ReadonlySet<RunPhrase>>(new Set());
const isWrong = computed(() => stage.value === "seek" && voice.value !== undefined && mistaken.value.has(voice.value.phrase));
const canIntercept = computed(() => signal.value === "hold" && !isWrong.value);
const spots = computed(() =>
  (wave.value?.voices ?? [])
    .filter((one) => met.value.has(one.at))
    .map((one) => ({ at: one.at, wrong: mistaken.value.has(one.phrase) })),
);
const status = computed(() => {
  if (stage.value !== "seek") return t("web.radio.signal.caught");
  return t(`web.radio.signal.${isWrong.value ? "wrong" : signal.value}`);
});
const readout = computed(() => {
  if (stage.value !== "seek" || !voice.value) return;
  const { phrase } = voice.value;
  // What the wrong voice was talking about: the mistake explains itself.
  if (isWrong.value) return meaningOf(phrase);
  return mute.value ? { lang: "en", text: glimpse(phraseWords(fullPhrase(phrase)), near.value) } : undefined;
});

const placed = shallowRef<readonly Tile[]>([]);
const verdict = ref<Verdict | null>(null);
const wrong = ref<number[]>([]);
/** Phrases put together at the first try, without the answer. */
const clean = shallowRef<ReadonlyMap<string, boolean>>(new Map());
const missed = ref(false);
const shown = ref(false);

const sound = shallowRef<RadioSound | null>(null);
const noClip = ref(false);
/** Played by reading: the sound is off, or a recording of this wave did not come. */
const mute = computed(() => !saved.value.sound || noClip.value);

const radio = useTemplateRef<InstanceType<typeof RadioSet>>("radio");
const heading = useTemplateRef<HTMLElement>("heading");
const clue = useTemplateRef<HTMLElement>("clue");
/** The clue is read while the knob is turned: both in sight, the receiver first of all. */
function takeUp(): void {
  clue.value?.scrollIntoView({ block: "nearest" });
  radio.value?.takeUp();
}
async function focusHeading(): Promise<void> {
  await nextTick();
  heading.value?.focus();
}

const said = computed(() => (wave.value ? fullPhrase(wave.value.phrase) : ""));
function meaningOf({ hints }: RunPhrase): { lang: string; text: string } | undefined {
  const code = [settings.value?.nativeLang ?? "", lang.value].find((candidate) => hints[candidate]);
  return code ? { lang: code, text: hints[code] as string } : undefined;
}
const meaning = computed(() => (wave.value ? meaningOf(wave.value.phrase) : undefined));

const hint = computed(() => {
  if (!verdict.value || verdict.value === "right") return "";
  if (verdict.value === "decoy") return t(mute.value ? "web.radio.hint.decoy.mute" : "web.radio.hint.decoy");
  return t(`web.radio.hint.${verdict.value}`);
});

/** A voice taken for another was not understood either: it is among the phrases to remember. */
const played = (right: boolean): PlayedPhrase[] =>
  [
    ...waves.value.map(({ phrase }) => phrase).filter(({ id }) => clean.value.get(id) === right),
    ...(right ? [] : mistaken.value),
  ].map((phrase) => {
      const own = meaningOf(phrase);
      return {
        id: phrase.id,
        text: fullPhrase(phrase),
        ...(own ? { meaning: own } : {}),
        // A card needs the learner's own language, not only that of the site.
        savable: Boolean(phrase.hints[settings.value?.nativeLang ?? ""]),
      };
    });

async function begin(): Promise<void> {
  sound.value?.close();
  // Before the first wait: a phone lets sound out only from inside the tap.
  sound.value = new RadioSound();
  try {
    const all = (await loadPart("run-phrases", () => import("@polyglot/core/run-phrases.json")))
      .default as unknown as readonly RunPhrase[];
    waves.value = dealWaves(phrasesFor(all, level.value, RUN_TOPICS), saved.value.known, dayOf(new Date()), Math.random);
  } catch {
    phase.value = "failed";
    return;
  }
  game.value += 1;
  index.value = 0;
  at.value = DIAL.middle;
  clean.value = new Map();
  mistaken.value = new Set();
  phase.value = "playing";
  practiceStep("radio", "started");
  await seek();
}

async function seek(): Promise<void> {
  stage.value = "seek";
  met.value = new Set();
  placed.value = [];
  verdict.value = null;
  wrong.value = [];
  missed.value = shown.value = noClip.value = false;
  if (saved.value.sound && wave.value) sound.value?.prepare(wave.value.voices.map(({ phrase }) => phrase.id));
  void playWave();
  await nextTick();
  takeUp();
}

/** What is to be heard at this moment: the air with whoever the needle stands by, or the caught phrase. */
async function playWave(): Promise<void> {
  const { value: now } = wave;
  if (!now || !sound.value) return;
  if (!saved.value.sound) return sound.value.hush();
  const playing = stage.value === "seek" ? sound.value.seek(voice.value?.phrase.id) : sound.value.say(now.phrase.id);
  if (stage.value === "seek") sound.value.near(near.value);
  if (!(await playing) && wave.value === now) {
    noClip.value = true;
    sound.value?.hush();
  }
}

async function hear(slowly = false): Promise<void> {
  const { value: now } = wave;
  if (!now || !sound.value) return;
  const heard = slowly ? sound.value.saySlowly(now.phrase.id) : sound.value.say(now.phrase.id);
  if (!(await heard) && wave.value === now) noClip.value = true;
}

function turnSound(on: boolean): void {
  change({ sound: on });
  if (on) noClip.value = false;
  void playWave();
}

function tune(to: number): void {
  if (stage.value !== "seek") return;
  const before = voice.value;
  at.value = to;
  if (signal.value === "hold" && voice.value && !met.value.has(voice.value.at)) {
    met.value = new Set([...met.value, voice.value.at]);
    haptic("tick");
  }
  if (mute.value) return;
  if (voice.value === before) sound.value?.near(near.value);
  else void playWave();
}

function intercept(): void {
  if (!wave.value || !voice.value || !canIntercept.value) return;
  const { phrase } = voice.value;
  if (phrase !== wave.value.phrase) {
    mistaken.value = new Set([...mistaken.value, phrase]);
    change({ known: remember(saved.value.known, new Map([[phrase.id, false]]), dayOf(new Date())) });
    haptic("error");
    // The button has gone dead under the finger or the key: the search goes on from the knob.
    takeUp();
    return;
  }
  at.value = wave.value.at;
  stage.value = "build";
  haptic("success");
  if (!mute.value) sound.value?.lock();
  void focusHeading().then(() => radio.value?.settle());
}

function place(tiles: readonly SentenceTile[]): void {
  placed.value = tiles as readonly Tile[];
  // The words struck out stay marked until they are taken back; what was said of the old answer goes.
  wrong.value = wrong.value.filter((index) => tiles.some((tile) => tile.index === index));
  verdict.value = null;
}

function check(): void {
  if (!wave.value) return;
  verdict.value = judge(wave.value, placed.value);
  if (verdict.value === "right") return settle();
  missed.value = true;
  wrong.value = placed.value.filter(({ decoy }) => decoy).map((tile) => tile.index);
  haptic("error");
  if (!mute.value) void hear();
}

function giveUp(): void {
  shown.value = true;
  settle();
  if (!mute.value) void hear();
}

/** At once, not at the end: a game left halfway counts too. */
function settle(): void {
  if (!wave.value) return;
  const { id } = wave.value.phrase;
  const right = !missed.value && !shown.value;
  clean.value = new Map([...clean.value, [id, right]]);
  change({ known: remember(saved.value.known, new Map([[id, right]]), dayOf(new Date())) });
  stage.value = "caught";
  if (!shown.value) haptic("success");
  void focusHeading();
}

function goOn(): void {
  sound.value?.hush();
  if (index.value < waves.value.length - 1) {
    index.value += 1;
    void seek();
    return;
  }
  phase.value = "done";
  practiceStep("radio", "finished");
  void focusHeading().then(() => window.scrollTo({ top: 0 }));
}

const words = useSaves({ atOnce: true });
const failedWord = computed(() => (wave.value?.words.includes(words.failed.value ?? "") ? words.failed.value : null));
function keep(word: string): void {
  const { value: now } = wave;
  if (!now) return;
  void words.save(word, async () => {
    await learnApi.saveHeardWord(now.phrase.id, word);
    practiceStep("radio", "saved");
  });
}

// Nobody listens in a hidden tab.
const onHidden = (): void => (document.hidden ? sound.value?.rest() : sound.value?.wake());
onMounted(() => document.addEventListener("visibilitychange", onHidden));
onBeforeUnmount(() => {
  document.removeEventListener("visibilitychange", onHidden);
  sound.value?.close();
});
</script>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .solved {
    animation: arrive 0.3s ease-out;
  }
  .tick {
    animation: pop 0.5s 0.1s cubic-bezier(0.3, 1.6, 0.5, 1) backwards;
  }
}
@keyframes arrive {
  from {
    opacity: 0;
    transform: scale(0.96);
  }
}
@keyframes pop {
  from {
    transform: scale(0);
  }
}
.game {
  container-type: inline-size;
}
.table {
  display: grid;
  gap: 1.5rem;
  grid-template-columns: minmax(0, 1fr);
}
/* What is looked for, and then put together: the same panel before and after the wave is caught. */
.wanted {
  @apply rounded-2xl bg-primary-soft px-4 py-3 text-primary-soft-fg;
}
.table.seeking {
  gap: 1rem;
}
@media (max-height: 740px) {
  .table.seeking {
    gap: 0.5rem;
  }
  .clue {
    @apply px-3 py-1.5;
  }
  .clue h2 {
    @apply text-xl;
  }
}
/* By the room the card has, not by the screen: beside the open menu a tablet's card is a phone's. */
@container (min-width: 36rem) {
  .table {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr);
    align-items: start;
  }
  .table.seeking {
    grid-template-rows: auto 1fr;
  }
  .seeking .set {
    grid-area: 1 / 1 / 3 / 2;
  }
  .seeking .clue {
    grid-area: 1 / 2;
  }
  .seeking .act {
    grid-area: 2 / 2;
  }
}
/* On a phone on its side the receiver takes the whole width while it is tuned, and the button stands beside the clue. */
@media (max-height: 480px) {
  .table.seeking {
    grid-template: auto auto / minmax(0, 1fr) auto;
    align-items: center;
  }
  .seeking .clue {
    grid-area: 1 / 1;
  }
  .seeking .act {
    grid-area: 1 / 2;
  }
  .seeking .set {
    grid-area: 2 / 1 / 3 / 3;
  }
}
</style>
