<template>
  <!-- One card to read: a little narrower than the page, so its lines stay easy to follow on a wide screen. -->
  <section class="max-w-4xl">
    <h1 class="page-title">{{ t(learning ? "web.review.learnTitle" : "web.review.title") }}</h1>
    <!-- Kept from the start when one dictionary was asked for, so the card below does not move. -->
    <p v-if="dictionaryId" class="mt-1 min-h-7 break-words text-xl text-ink-muted">
      <template v-if="state?.dictionary">{{ state.dictionary.icon ? `${state.dictionary.icon} ` : "" }}{{ state.dictionary.name }}</template>
    </p>

    <p v-if="day" class="mt-1 min-h-7 text-xl text-ink-muted first-letter:uppercase">{{ weekdayAndDate(day) }}</p>

    <!-- Only good news interrupts the deck; the visit's tally waits for the end of the round. -->
    <div role="status">
      <p v-if="lastStageUp && !stage" class="mt-4 flex items-start gap-2 rounded-2xl bg-primary-soft px-4 py-3 text-base font-semibold text-primary-soft-fg">
        <TrendingUp class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <span class="min-w-0 break-words">{{ t("web.review.stageUp", { word: lastStageUp.word, stage: t(`web.progress.stage.${lastStageUp.stage}`) }) }}</span>
      </p>
    </div>

    <div v-if="removed" class="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface-muted px-4 py-3 text-sm" role="status">
      <span class="min-w-0 text-ink-muted">{{ t("web.dictionary.removed", { word: removed.word }) }}</span>
      <button type="button" class="btn-secondary" :disabled="busy" @click="undo">
        <Undo2 class="size-4" aria-hidden="true" />{{ t("web.dictionary.undo") }}
      </button>
    </div>

    <div v-if="failed" role="alert" class="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">
      <span>{{ t("web.common.error") }}</span>
      <button type="button" class="btn-secondary" :disabled="busy" @click="retry">{{ t("web.common.retry") }}</button>
    </div>
    <div v-else-if="!state" class="card mt-6"><MonsterLoader :label="t('web.common.loading')" /></div>
    <!-- Nothing shown yet and nothing to show: the learner has no words, so the way forward is saving one. -->
    <div v-else-if="!card && seen.length === 0 && stage?.task !== 'review' && !day" class="card mt-6 space-y-4">
      <p class="text-base text-ink-muted">{{ t(learning ? "web.review.learnEmpty" : "web.review.empty") }}</p>
      <a v-if="learning" class="btn-primary" :href="inStage('/learn/pick/', { lang: learning.lang, task: 'words' })">{{ t("web.learn.hub.pick.title") }}</a>
      <a v-else class="btn-primary" href="/translate/">{{ t("web.review.emptyAction") }}</a>
    </div>
    <!-- On the day's plan the end of a deck is a step up the Ascent: one way on, and no figures about how it went. -->
    <div v-else-if="!card && !day && (stage || pathNext)" class="card mt-6 space-y-4">
      <h2 ref="ending" tabindex="-1" class="text-2xl font-semibold outline-none">{{ t(stage ? "web.common.done" : "web.review.done") }}</h2>
      <p class="min-h-7 text-base font-semibold" aria-live="polite">
        <template v-if="pathNext?.settled"><span v-if="pathNext.href !== '/path/'" class="block text-sm font-normal text-ink-muted">{{ t("web.rules.next") }}</span>{{ pathNext.title }}</template>
      </p>
      <div class="page-action flex flex-wrap gap-2">
        <button v-if="!stage" type="button" class="btn-secondary" :disabled="busy" @click="anotherRound">{{ t("web.review.doneMore") }}</button>
        <!-- Held until the last answer is counted: it would lead to one thing and a moment later to another. -->
        <button v-if="pathNext && !pathNext.settled" type="button" class="btn-primary" disabled>{{ t("web.rules.next") }}</button>
        <a v-else class="btn-primary" :href="pathNext?.href ?? '/path/'">{{ pathNext?.label ?? t("web.path.open") }}</a>
      </div>
    </div>
    <div v-else-if="!card" class="card mt-6 space-y-4" role="status">
      <p class="text-xl font-semibold">{{ t(day ? "web.common.done" : "web.review.done") }}</p>
      <p v-if="session.cards > 0" class="text-base text-ink-muted">{{ t("web.review.session", session) }}</p>
      <div class="flex flex-wrap gap-2">
        <button type="button" class="btn-primary" :disabled="busy" @click="anotherRound">{{ t("web.review.doneMore") }}</button>
        <a v-if="day" class="btn-secondary" href="/path/history/">{{ t("web.path.history.title") }}</a>
        <a v-else class="btn-secondary" :href="dictionaryId ? `/dictionary/?dict=${dictionaryId}` : '/dictionary/'">{{ t("web.review.doneDictionary") }}</a>
      </div>
    </div>

    <article v-else ref="cardBox" :key="cardSeq" class="card mt-6 scroll-mt-20 space-y-5" aria-live="polite">
      <header class="space-y-3">
        <p v-if="picked" class="text-sm font-semibold uppercase tracking-wide text-primary">{{ t("web.review.picked") }}</p>
        <p v-else-if="card.ahead" class="text-sm font-semibold uppercase tracking-wide text-ink-muted">{{ t("web.review.ahead") }}</p>
        <!-- Sound sits by the language, on every card: you want to hear the word while reading it.
             The card's buttons share this row, so the word below has the full width. -->
        <div class="flex items-center gap-2">
          <LangBadge yielding :code="card.detail.sourceLang" />
          <SpeakButton
            v-if="speaks(card.detail.sourceLang)"
            :entry-id="card.entryId"
            :lang="card.detail.sourceLang"
            :text="card.front.headword"
            :access="card.audio.access"
            @locked="showPlansFor"
            @notice="showNotice"
          />
          <div class="ml-auto flex shrink-0 items-center gap-2">
            <WordExploreMenu :explore="explore" />
            <PopoverRoot :open="frontOpen" @update:open="setFrontPanel">
              <PopoverTrigger class="btn-icon" :aria-label="t('web.review.frontSettings')" :title="t('web.review.frontSettings')">
                <Settings2 class="size-4" aria-hidden="true" />
              </PopoverTrigger>
              <PopoverPortal>
                <!-- A floating panel, not an inline block: opening it must not push the card down. -->
                <PopoverContent
                  align="end"
                  :side-offset="8"
                  :collision-padding="16"
                  class="z-30 w-80 max-w-[calc(100vw-2rem)] menu p-2 [overflow-wrap:normal]"
                >
                  <p class="px-3 pb-2 pt-2 text-sm font-semibold text-ink-muted">{{ t("web.review.frontSettings") }}</p>
                  <p v-if="!frontFields" class="px-3 py-2 text-sm text-ink-muted">{{ t("web.common.loading") }}</p>
                  <MenuCheck
                    v-for="field in frontFieldKeys"
                    v-else
                    :key="field"
                    :checked="frontFields[field] && frontHas(field)"
                    :disabled="!frontHas(field)"
                    @change="setFrontField(field, $event)"
                  >
                    {{ t(`web.review.front.${field}`) }}
                    <span v-if="!frontHas(field)" class="text-sm text-ink-muted">{{ t("web.review.front.missing") }}</span>
                  </MenuCheck>
                </PopoverContent>
              </PopoverPortal>
            </PopoverRoot>
          </div>
        </div>
        <WordHeadline as="h2" size="xl" :text="card.front.headword" :emoji="card.detail.emoji" />
        <SynonymList :synonyms="card.front.synonyms" />
        <p v-if="card.front.hint" class="flex items-start gap-2 text-base italic text-ink-muted"><Lightbulb class="mt-1 size-4 shrink-0" aria-hidden="true" />{{ card.front.hint }}</p>
        <p v-if="card.front.example" class="border-l-2 border-line pl-3 text-base font-medium">{{ card.front.example }}</p>
      </header>

      <p v-if="notice" role="status" class="rounded-2xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">{{ t(notice) }}</p>

      <template v-if="revealed">
        <!-- Rating sits right under the answer, the word with its synonyms: below the notes and examples it fell off the screen. On a phone it floats. -->
        <div v-if="split.answer.length > 0" class="divide-y divide-line rounded-2xl bg-surface-muted px-4">
          <TranslationBlock v-for="(translation, index) in split.answer" :key="translation.lang" class="py-4" :translation="translation">
            <template #speak>
              <SpeakButton
                v-if="speaks(translation.lang)"
                :entry-id="card.entryId"
                :lang="translation.lang"
                :text="translation.text"
                :access="card.audio.access"
                @locked="showPlansFor"
                @notice="showNotice"
              />
            </template>
            <template v-if="index === 0" #underAnswer>
              <div ref="gradesAnchor" class="rating-anchor">
                <ReviewRating class="mt-4" :ratings="ratings" :busy="busy" @rate="rateByTap" />
              </div>
            </template>
          </TranslationBlock>
        </div>

        <!-- A card saved without translations still has to be rated, or the deck would stop on it. -->
        <ReviewRating v-if="split.answer.length === 0" :ratings="ratings" :busy="busy" @rate="rateByTap" />

        <!-- The answer ends here: the rest waits in rows named by what they hold. -->
        <div class="space-y-2">
          <NativeMeaningBlock :meaning="card.detail.nativeMeaning" :usage="card.detail.sourceUsage" />
          <WordEtymology :explore="explore" />
          <CardFold v-if="split.rest.length > 0" :label="t('web.review.otherLanguages')" :icon="Languages">
            <div class="-my-4 divide-y divide-line">
              <TranslationBlock v-for="translation in split.rest" :key="translation.lang" class="py-4" :translation="translation">
                <template #speak>
                  <SpeakButton
                    v-if="speaks(translation.lang)"
                    :entry-id="card.entryId"
                    :lang="translation.lang"
                    :text="translation.text"
                    :access="card.audio.access"
                    @locked="showPlansFor"
                    @notice="showNotice"
                  />
                </template>
              </TranslationBlock>
            </div>
          </CardFold>
        </div>

        <WordExplorePanel :explore="explore" />
      </template>
      <div v-else class="page-action text-center">
        <button type="button" class="btn-primary w-full sm:w-auto" @click="revealByTap">
          {{ t("web.review.reveal") }}
          <span class="btn-chip" aria-hidden="true"><Eye class="size-4" /></span>
        </button>
      </div>

      <!-- After the answer only: before it the card asks one thing. -->
      <div v-if="revealed" class="border-t border-line pt-4 text-center">
        <button type="button" class="btn-secondary !text-danger" :disabled="busy" @click="remove">
          <Trash2 class="size-4" aria-hidden="true" />{{ t("web.dictionary.remove") }}
        </button>
      </div>
    </article>
  </section>
</template>

<script setup lang="ts">
import WordHeadline from "./word/WordHeadline.vue";
import SynonymList from "./word/SynonymList.vue";
import LangBadge from "./LangBadge.vue";
import { Eye, Languages, Lightbulb, Settings2, Trash2, TrendingUp, Undo2 } from "lucide-vue-next";
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from "reka-ui";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { ApiError, api, type ReviewDeck } from "../lib/api";
import { haptic } from "../lib/haptics";
import { t } from "../lib/i18n";
import { weekdayAndDate } from "../lib/long-date";
import { keptToday } from "../lib/kept-today";
import { nextOnPage, pathNext } from "../lib/path-place";
import { inStage, pathStageIn } from "../lib/path-stage";
import { practiceStep } from "../lib/practice-log";
import { splitAnswer } from "../lib/card-order";
import { useWordExplore } from "../lib/use-word-explore";
import { settings } from "../lib/settings-store";
import type { CardFrontFields, Rating, ReviewState, WordStage } from "../lib/types";
import CardFold from "./CardFold.vue";
import MenuCheck from "./MenuCheck.vue";
import MonsterLoader from "./MonsterLoader.vue";
import NativeMeaningBlock from "./NativeMeaningBlock.vue";
import ReviewRating from "./ReviewRating.vue";
import { showPlansFor } from "../lib/paid-features";
import SpeakButton from "./SpeakButton.vue";
import TranslationBlock from "./TranslationBlock.vue";
import WordExploreMenu from "./WordExploreMenu.vue";
import WordEtymology from "./WordEtymology.vue";
import WordExplorePanel from "./WordExplorePanel.vue";

const ratings = [
  { value: "again", label: "web.review.again" },
  { value: "hard", label: "web.review.hard" },
  { value: "good", label: "web.review.good" },
  { value: "easy", label: "web.review.easy" },
] as const satisfies readonly { value: Rating; label: string }[];

// "Review" on a dictionary's page asks for that dictionary's words only.
const dictionaryId = Number(new URLSearchParams(window.location.search).get("dict")) || undefined;
const stage = pathStageIn(window.location.search);
/** A day gone by on the Path, gone through again from its history: `?day=2026-12-24&lang=en`. */
const day = /[?&]day=(\d{4}-\d{2}-\d{2})(&|$)/.exec(window.location.search)?.[1];
const dayLang = (day && new URLSearchParams(window.location.search).get("lang")) || undefined;
/** Opened as the learning of the day: words saved and not recalled yet, before the ones that are due. */
const learning = stage?.task === "learn" ? stage : null;
const deck: ReviewDeck = { dictionary: dictionaryId, unlearnt: learning ? true : undefined, learnt: stage?.task === "review" || undefined, lang: stage?.lang ?? dayLang, day };
const state = ref<ReviewState | null>(null);
const card = computed(() => state.value?.card ?? null);
const split = computed(() =>
  // A day of the plan asks for its own language: the others the word was saved in stand below, as something extra.
  splitAnswer(card.value?.detail.details ?? [], settings.value?.nativeLang, deck.lang ? [deck.lang] : settings.value?.learningLangs),
);
// Bumped per card so the next card opens folded, with fresh speaker buttons.
const cardSeq = ref(0);
const revealed = ref(false);
// On a phone the grades and "Show answer" take each other's place under the finger: the second tap of a double tap must
// neither grade a word unread nor open the next answer before the word is seen.
const DOUBLE_TAP_MS = 400;
let swappedAt = Number.NEGATIVE_INFINITY;
const secondTap = (): boolean => performance.now() - swappedAt < DOUBLE_TAP_MS;
const cardBox = ref<HTMLElement | null>(null);
// An array: it sits inside the v-for over the answers.
const gradesAnchor = ref<HTMLElement[]>([]);
// Only once the answer shows: the word's history or the mentor would give it away. Each reveal starts clean.
const explore = useWordExplore(() => (card.value && revealed.value ? { kind: "entry", entry: card.value.detail } : null));
const busy = ref(false);
const failed = ref(false);
const picked = ref(false);
const notice = ref<string | null>(null);
// This visit's tally, the web's version of the bot's Cards finish screen.
const session = ref({ cards: 0, recalled: 0, up: 0 });
const lastStageUp = ref<{ word: string; stage: WordStage } | null>(null);
// The bot's fc:del / fc:undo: the word leaves the dictionary, the deck goes on, one tap brings it back.
const removed = ref<{ entryId: number; word: string } | null>(null);
// Words this session already showed: the server keeps no deck, so it needs them to move on and to end.
const seen = ref<number[]>([]);

function markSeen(entryId: number): void {
  if (!seen.value.includes(entryId)) seen.value = [...seen.value, entryId];
}

// Left and opened again, a stage of the day goes on with the next card, not with those just answered.
const shownToday = keptToday<{ lang: string; task: string; seen: number[] }>("web.path.cards");
if (stage) {
  const kept = shownToday.read();
  if (kept?.task === stage.task && kept.lang === stage.lang) seen.value = kept.seen;
  watch(seen, (now) => shownToday.write({ lang: stage.lang, task: stage.task, seen: now }));
}

// A stage has no rounds: it goes on until the plan has its words. How many it wants is known once, then counted here,
// so that the last answer ends it at once and not a request later.
const wanted = ref<number | null>(null);
let counted = 0;
watch(
  pathNext,
  (now) => {
    if (stage && wanted.value === null && now?.settled && now.after === stage.task) wanted.value = now.left + counted;
  },
  { immediate: true },
);
const enough = (): boolean => wanted.value !== null && wanted.value > 0 && counted >= wanted.value;

/** The deck of a stage: closed once the plan has its words, dealt anew when it runs out before that. */
async function onStage(next: ReviewState): Promise<ReviewState> {
  if (!stage) return next;
  if (enough()) return { ...next, card: null };
  if (next.card || seen.value.length === 0 || wanted.value === 0) return next;
  seen.value = [];
  return api.reviewNext([], deck);
}

const ending = ref<HTMLElement | null>(null);
const ended = computed(() => state.value !== null && !failed.value && !card.value && pathNext.value !== null && (seen.value.length > 0 || stage?.task === "review"));
watch(ended, async (now) => {
  nextOnPage.value = now;
  if (!now) return;
  await nextTick();
  // The grade pressed last is gone.
  ending.value?.focus({ preventScroll: true });
});

// The bot's card-settings toggles, on the card itself: a change redraws this card's front in place.
const frontFieldKeys = ["hint", "synonyms", "example"] as const satisfies readonly (keyof CardFrontFields)[];
const frontOpen = ref(false);
const frontFields = ref<CardFrontFields | null>(null);
// Toggles save one after another, so a quick double change still lands in the order it was made.
let frontSaves: Promise<void> = Promise.resolve();

// An aid this word does not have would change nothing on the card, so it is disabled rather than looking broken.
function frontHas(field: keyof CardFrontFields): boolean {
  return card.value?.front.available[field] ?? false;
}

async function setFrontPanel(open: boolean): Promise<void> {
  frontOpen.value = open;
  if (!open || frontFields.value) return;
  try {
    frontFields.value = await api.cardFront();
  } catch {
    frontOpen.value = false;
    notice.value = "web.common.error";
  }
}

// Optimistic: the box flips at once and stays enabled. Disabling it for the round-trip made every
// checkbox blink through the browser's disabled style (black on iOS) on each tap.
function setFrontField(field: keyof CardFrontFields, enabled: boolean): void {
  const fields = frontFields.value;
  if (!card.value || !fields) return;
  frontFields.value = { ...fields, [field]: enabled };
  frontSaves = frontSaves.then(() => saveFrontField(field, enabled));
}

async function saveFrontField(field: keyof CardFrontFields, enabled: boolean): Promise<void> {
  try {
    await api.setCardFront(field, enabled);
    const entryId = card.value?.entryId;
    if (entryId == null) return;
    // Swap only the card data: the reveal and the open panel stay as the learner left them.
    const fresh = await api.reviewCard(entryId);
    const current = card.value;
    // A single-card fetch never carries `ahead`; keep the label so the card does not jump.
    if (current && fresh.card?.entryId === current.entryId) state.value = { ...fresh, card: { ...fresh.card, ahead: current.ahead } };
  } catch {
    if (frontFields.value) frontFields.value = { ...frontFields.value, [field]: !enabled };
    notice.value = "web.common.error";
  }
}

function speaks(lang: string): boolean {
  const audio = card.value?.audio;
  return audio != null && audio.langs.includes(lang);
}

function showNotice(key: string): void {
  notice.value = key;
}

async function show(next: Promise<ReviewState>): Promise<void> {
  failed.value = false;
  try {
    const dealt = await onStage(await next);
    // The first card of a visit takes no button's place.
    if (state.value) swappedAt = performance.now();
    state.value = dealt;
    revealed.value = false;
    notice.value = null;
    cardSeq.value += 1;
  } catch {
    failed.value = true;
    return;
  }
  await nextTick();
  // The last card may have been scrolled down to its answer; the next one is read from its word.
  if (cardBox.value && cardBox.value.getBoundingClientRect().top < 0) cardBox.value.scrollIntoView({ block: "start" });
}

async function reveal(): Promise<void> {
  revealed.value = true;
  swappedAt = performance.now();
  await nextTick();
  // A long front pushes the answer off the screen or under the phone's floating grades: it must be seen to be graded.
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  gradesAnchor.value[0]?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
}

function rateByTap(rating: Rating): void {
  if (!secondTap()) void rate(rating);
}

function revealByTap(): void {
  if (!secondTap()) void reveal();
}

async function rate(rating: Rating): Promise<void> {
  const current = card.value;
  if (!current || busy.value) return;
  busy.value = true;
  picked.value = false;
  removed.value = null;
  haptic("tap");
  try {
    await show(
      api.rate(current.entryId, rating, seenWith(current.entryId), deck).then(
        (next) => {
          tally(current.front.headword, rating, next.stageUp ?? null);
          return next;
        },
        (error: unknown) => {
          // The word was deleted elsewhere (e.g. in the bot): skip to the next card instead of failing.
          if (error instanceof ApiError && error.status === 404) return api.reviewNext(seen.value, deck);
          throw error;
        },
      ),
    );
    if (!failed.value && !card.value) practiceStep("cards", "finished");
  } finally {
    busy.value = false;
  }
}

function tally(word: string, rating: Rating, stageUp: WordStage | null): void {
  if (session.value.cards === 0) practiceStep("cards", "started");
  const recalled = rating === "good" || rating === "easy";
  // As the plan counts them: an old word is repeated by any answer, a new one is learnt once it is known.
  if (!learning || rating !== "again") counted++;
  session.value = {
    cards: session.value.cards + 1,
    recalled: session.value.recalled + (recalled ? 1 : 0),
    up: session.value.up + (stageUp ? 1 : 0),
  };
  lastStageUp.value = stageUp ? { word, stage: stageUp } : null;
}

async function remove(): Promise<void> {
  const current = card.value;
  if (!current || busy.value) return;
  busy.value = true;
  picked.value = false;
  try {
    // A 404 means it was already removed elsewhere: it leaves the deck, with nothing to undo.
    const wasRemoved = await api.removeEntry(current.entryId).then(
      () => true,
      (error: unknown) => {
        if (error instanceof ApiError && error.status === 404) return false;
        throw error;
      },
    );
    removed.value = wasRemoved ? { entryId: current.entryId, word: current.front.headword } : null;
    await show(api.reviewNext(seenWith(current.entryId), deck));
  } catch {
    failed.value = true;
  } finally {
    busy.value = false;
  }
}

async function undo(): Promise<void> {
  const last = removed.value;
  if (!last || busy.value) return;
  busy.value = true;
  try {
    await api.restoreEntry(last.entryId);
    removed.value = null;
    await show(api.reviewCard(last.entryId));
  } catch {
    failed.value = true;
  } finally {
    busy.value = false;
  }
}

// "Review this word" from the dictionary opens with that card; a deleted or unreviewable word falls back to the deck.
function requestedCard(): Promise<ReviewState> {
  const entryId = Number(new URLSearchParams(window.location.search).get("entry"));
  if (!Number.isInteger(entryId) || entryId <= 0) return api.reviewNext(seen.value, deck);
  return api.reviewCard(entryId).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 404) return api.reviewNext(seen.value, deck);
    throw error;
  });
}

function seenWith(entryId: number): number[] {
  markSeen(entryId);
  return seen.value;
}

async function retry(): Promise<void> {
  if (busy.value) return;
  busy.value = true;
  try {
    await show(state.value ? api.reviewNext(seen.value, deck) : requestedCard());
  } finally {
    busy.value = false;
  }
}

async function anotherRound(): Promise<void> {
  if (busy.value) return;
  seen.value = [];
  busy.value = true;
  try {
    await show(api.reviewNext([], deck));
  } finally {
    busy.value = false;
  }
}

// Space reveals, 1–4 rate: a keyboard session needs no mouse. Typing in a field or an open panel wins.
function onKey(event: KeyboardEvent): void {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || frontOpen.value) return;
  const target = event.target as HTMLElement | null;
  if (target?.closest("input, textarea, select, button, a, [contenteditable]")) return;
  if (!card.value || busy.value) return;
  if (!revealed.value && (event.key === " " || event.key === "Enter")) {
    event.preventDefault();
    void reveal();
    return;
  }
  const rating = revealed.value ? ratings[Number(event.key) - 1] : undefined;
  if (rating) {
    event.preventDefault();
    void rate(rating.value);
  }
}

onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKey);
  nextOnPage.value = false;
});

onMounted(async () => {
  window.addEventListener("keydown", onKey);
  const requested = new URLSearchParams(window.location.search).has("entry");
  await show(requestedCard());
  // Only the first card is the picked word; the card after a rating is the normal deck.
  picked.value = requested && card.value != null;
});
</script>
