<template>
  <section class="space-y-4">
    <template v-if="!inSheet">
      <BackLink :href="stage ? '/path/' : '/learn/'" :label="t(stage ? pathTitle : 'web.nav.learn')" />
      <h1 class="page-title">{{ t(stage ? "web.review.learnTitle" : "web.learn.pick") }}</h1>
    </template>

    <MonsterLoader v-if="loading" compact :label="t('web.common.loading')" />
    <p v-else-if="noLanguage" class="card text-base">{{ t("web.learn.pick.noLanguage") }}</p>
    <p v-else-if="presets.length === 0 && !set" class="card text-base">{{ t("web.learn.pick.noPresets") }}</p>

    <template v-else-if="!set && !busy">
      <p v-if="empty || !ofToday" class="text-base text-ink-muted">{{ empty ? t("web.learn.pick.nothingNew") : t("web.learn.pick.intro") }}</p>
      <!-- The language comes first and stays in view: asked after the tap, it opened below the list, off-screen on a phone. -->
      <div v-if="langs.length > 1 && !stage">
        <label class="mb-1 block text-sm font-medium" for="pick-lang">{{ t("web.learn.pick.chooseLang") }}</label>
        <AppSelect id="pick-lang" v-model="lang" :options="langs.map((option) => ({ value: option.code, label: option.name, lang: option.code }))" />
      </div>
      <button v-if="ofToday" type="button" class="card flex min-h-24 w-full items-center gap-4 text-left text-xl font-semibold state-layer" @click="generate({ skill: ofToday.id })">
        <TopicIcon :slug="undefined" />
        <span class="min-w-0"><span class="block text-sm font-medium text-primary">{{ t("web.short.step") }}</span>{{ ofToday.title }}</span>
      </button>
      <section v-if="ownTopics.length > 0 && (!ofToday || othersAsked)" class="space-y-3" aria-labelledby="pick-own">
        <h2 id="pick-own" class="text-xl font-bold">{{ t("web.path.topics.mine") }}</h2>
        <ul class="grid gap-3 sm:grid-cols-2">
          <li v-for="(topic, index) in ownTopics" :key="topic" class="grid">
            <button type="button" class="card flex min-h-24 w-full items-center gap-4 text-left text-xl font-semibold state-layer" @click="generate({ topic })">
              <TopicIcon :slug="topic" />
              <span class="min-w-0">{{ topicName(topic) }}<span v-if="index === 0 && ownTopics.length > 1" class="block text-sm font-medium text-primary">{{ t("web.path.topics.day") }}</span></span>
            </button>
          </li>
        </ul>
        <h2 v-if="allTopics" class="pt-3 text-xl font-bold">{{ t("web.learn.pick.otherTopics") }}</h2>
      </section>
      <button v-if="!allTopics" type="button" class="btn-secondary max-md:w-full" @click="othersAsked = true">{{ t("web.learn.pick.otherTopics") }}</button>
      <ul v-if="allTopics" class="grid gap-3 sm:grid-cols-2">
        <li v-for="preset in offered" :key="preset.id" class="grid">
          <!-- Room for two lines, so a deal of longer titles does not move the button below. -->
          <button type="button" class="card flex min-h-24 w-full items-center gap-4 text-left text-xl font-semibold state-layer" @click="generate({ presetId: preset.id })">
            <TopicIcon :slug="preset.slug" />{{ preset.title }}
          </button>
        </li>
      </ul>
      <button v-if="allTopics && shownPresets.length > TOPICS_AT_ONCE" type="button" class="btn-secondary max-md:w-full" @click="dealTopics">
        <RefreshCw class="size-5" aria-hidden="true" />{{ t("web.learn.pick.otherTopics") }}
      </button>
    </template>

    <MonsterLoader v-if="busy" compact :label="t('web.learn.pick.generating')" />
    <LimitNotice v-if="limit" :reason="limit.reason" :reset-at="limit.resetAt" />
    <p v-else-if="errorKey" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t(errorKey) }}</p>

    <section v-if="set && !busy" class="space-y-4" aria-live="polite">
      <h2 class="flex items-center gap-3 text-2xl font-semibold"><TopicIcon :slug="openedSlug" />{{ set.run.title }}</h2>
      <!-- On the day's plan one button in one place: save, more words while the plan wants them, then on to the next task. -->
      <div v-if="stage" class="page-action flex gap-2">
        <button v-if="step === 'next' && !allSaved" type="button" class="btn-secondary" @click="saveAll">{{ t("web.learn.pick.saveAll") }}</button>
        <a v-if="step === 'next'" ref="onward" class="btn-primary" :href="pathNext?.href" :aria-label="`${pathNext?.label}: ${pathNext?.title}`">{{ pathNext?.label }}</a>
        <button v-else-if="step === 'more'" type="button" class="btn-primary" @click="opened && generate(opened)">{{ t("web.learn.pick.more") }}</button>
        <button v-else type="button" class="btn-primary" :disabled="allSaved" @click="saveAll">{{ t("web.learn.pick.saveAll") }}</button>
      </div>
      <ul class="space-y-3">
        <li v-for="item in set.items" :key="item.id">
          <PickItemCard
            :item="item"
            :lang="set.run.lang.code"
            :native-lang="nativeLang"
            :audio="set.audio"
            :state="saveState(item)"
            :pending="savingIds.has(item.id)"
            @save="save(item)"
            @remove="setSaved(item, false)"
            @restore="setSaved(item, true)"
            @notice="(key) => toast(t(key))"
          />
        </li>
      </ul>
      <div v-if="stage" class="flex flex-wrap gap-2">
        <button type="button" class="btn-secondary" @click="leaveSet">{{ t("web.learn.pick.otherTopics") }}</button>
        <button v-if="step !== 'more'" type="button" class="btn-secondary" @click="opened && generate(opened)">{{ t("web.learn.pick.more") }}</button>
      </div>
      <!-- Right-handed thumb zone: the main action, more words, sits last on the right. -->
      <div v-else class="flex justify-end gap-2 max-md:contents">
        <button type="button" class="btn-secondary max-md:mt-4 max-md:w-full" @click="leaveSet">{{ t("web.learn.pick.otherTopics") }}</button>
        <div class="block-action flex justify-end gap-2 max-md:mt-4">
          <button type="button" class="btn-secondary" :disabled="allSaved" @click="saveAll">
            {{ t("web.learn.pick.saveAll") }}
          </button>
          <button type="button" class="btn-primary" @click="opened && generate(opened)">{{ t("web.learn.pick.more") }}</button>
        </div>
      </div>
    </section>
  </section>
</template>

<script setup lang="ts">
import { RefreshCw } from "lucide-vue-next";
import BackLink from "./BackLink.vue";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from "vue";
import { ApiError, api } from "../lib/api";
import { t } from "../lib/i18n";
import { markStep } from "../lib/first-steps";
import { loadMe } from "../lib/me-store";
import { keptToday } from "../lib/kept-today";
import { nextOnPage, pathNext, placeIn } from "../lib/path-place";
import { PATH_LANG_KEY, pathStageIn, planLangIn, skillOfDay } from "../lib/path-stage";
import { topicName, topicsFrom } from "../lib/path-topics";
import { practiceStep } from "../lib/practice-log";
import { type LangOption, learnApi, type PickedSet, type PickItem, type PickPreset, type PickSource } from "../lib/learn-api";
import type { SaveState } from "../lib/save-button";
import { settings } from "../lib/settings-store";
import type { PathSkill } from "../lib/types";
import { followsPath, pathTitle } from "../lib/path-choice";
import { toast } from "../lib/toast";
import { pathSaved } from "../lib/use-path";
import { dealt, TOPICS_AT_ONCE } from "../lib/topic-deal";
import AppSelect from "./AppSelect.vue";
import LimitNotice from "./LimitNotice.vue";
import MonsterLoader from "./MonsterLoader.vue";
import PickItemCard from "./PickItemCard.vue";
import TopicIcon from "./TopicIcon.vue";

/** `inSheet`: one of the first steps, over the page the learner is on; the sheet has the title and the way back. */
const props = defineProps<{ inSheet?: boolean }>();

/** Opened as a stage of the day: the words are for the language of that plan. */
const stage = props.inSheet ? null : pathStageIn(window.location.search);

const loading = ref(true);
const noLanguage = ref(false);
const presets = ref<PickPreset[]>([]);
/** Set by the plan this was opened from, which has one language. */
const planLang = stage?.lang ?? (props.inSheet ? undefined : planLangIn(window.location.search));
const lang = ref(planLang);
const set = ref<PickedSet | null>(null);
const busy = ref(false);
const empty = ref(false);
const savingIds = ref(new Set<number>());
// Removed from the dictionary while on screen: the item keeps its entry, so Save restores it.
const removedIds = ref(new Set<number>());
const limit = ref<{ reason?: "plan" | "daily_ceiling"; resetAt?: string } | null>(null);
const errorKey = ref<string | null>(null);

const nativeLang = computed(() => settings.value?.nativeLang ?? "");

const langs = computed<LangOption[]>(() => {
  const seen = new Map<string, LangOption>();
  for (const preset of presets.value) for (const option of preset.langs) if (!seen.has(option.code)) seen.set(option.code, option);
  return [...seen.values()];
});

const shownPresets = computed(() => presets.value.filter((preset) => preset.langs.some((option) => option.code === lang.value)));

const deal = ref(0);
const offered = computed(() => dealt(shownPresets.value, deal.value));
const opened = ref<PickSource | null>(null);
const openedSlug = computed(() => {
  const about = opened.value;
  if (!about || "skill" in about) return undefined;
  return "topic" in about ? about.topic : presets.value.find((preset) => preset.id === about.presetId)?.slug;
});
/** On a short route the words are those of the day's step: said in its scene the same day, they stay. */
const daySkill = ref<PathSkill | null>(null);
/** Nothing new was left in these a moment ago: asked again, they would cost a try and give the same. */
const usedUp = ref<string[]>([]);
const ownTopics = computed(() => topicsFrom().filter((topic) => !usedUp.value.includes(topic)));
const ofToday = computed(() => (daySkill.value && !usedUp.value.includes(daySkill.value.id) ? daySkill.value : null));
const othersAsked = ref(false);
/** On the day's plan the learner's own topics come alone, the rest at a tap: one thing to choose from, not two. */
const allTopics = computed(() => !stage || othersAsked.value || (!ofToday.value && ownTopics.value.length === 0));
watch(lang, () => {
  deal.value = 0;
});

function dealTopics(): void {
  deal.value += 1;
}

// Back from a set, the learner asked for other topics: not the six they just chose from.
function leaveSet(): void {
  set.value = null;
  dealTopics();
}

function keepLangValid(): void {
  // Another language than the plan's would be worse than no ready-made topics in this one.
  if (planLang && lang.value === planLang && settings.value?.learningLangs.includes(planLang)) return;
  if (!langs.value.some((option) => option.code === lang.value)) lang.value = langs.value[0]?.code;
}

async function generate(about: PickSource): Promise<void> {
  const code = set.value?.run.lang.code ?? lang.value;
  if (!code) return;
  opened.value = about;
  busy.value = true;
  limit.value = null;
  errorKey.value = null;
  practiceStep("pick", "started");
  try {
    const outcome = await learnApi.pickSet(about, code);
    if (outcome.status === "empty") {
      empty.value = true;
      if (!("presetId" in about)) usedUp.value = [...usedUp.value, "topic" in about ? about.topic : about.skill];
      set.value = null;
      presets.value = outcome.others;
      deal.value = 0;
      keepLangValid();
    } else {
      empty.value = false;
      set.value = { audio: outcome.audio, run: outcome.run, items: outcome.items };
      practiceStep("pick", "finished");
      markStep("picked");
    }
  } catch (err) {
    if (err instanceof ApiError && err.code === "limit")
      limit.value = { reason: err.body.reason as "plan" | "daily_ceiling", resetAt: err.body.resetAt };
    else if (err instanceof ApiError && err.code === "preset_gone") errorKey.value = "web.learn.pick.presetGone";
    else errorKey.value = "web.learn.pick.failed";
  } finally {
    busy.value = false;
  }
}

function saveState(item: PickItem): SaveState {
  if (removedIds.value.has(item.id)) return "removed";
  return item.saved ? "saved" : "unsaved";
}

const allSaved = computed(() => set.value?.items.every((item) => saveState(item) === "saved") ?? false);

/** What the button of the day's stage does now. The plan counts the words, so it also says when there are enough. */
const step = computed(() => {
  const plan = pathNext.value?.after === "words" ? pathNext.value : null;
  if (plan && plan.left <= 0) return "next";
  return allSaved.value && plan?.settled ? "more" : "save";
});
const onward = useTemplateRef<HTMLElement>("onward");
const leadsOn = computed(() => stage !== null && set.value !== null && !busy.value && step.value === "next");
watch(leadsOn, async (now) => {
  nextOnPage.value = now;
  await nextTick();
  // The button that was pressed has gone, and the focus with it.
  if (now && document.activeElement === document.body) onward.value?.focus({ preventScroll: true });
});
onBeforeUnmount(() => {
  nextOnPage.value = false;
});

function toggled(ids: Set<number>, id: number, on: boolean): Set<number> {
  const next = new Set(ids);
  if (on) next.add(id);
  else next.delete(id);
  return next;
}

// Same as the translate card: one button that turns into its opposite, and a toast after every change.
async function withPending(item: PickItem, action: () => Promise<void>): Promise<void> {
  if (savingIds.value.has(item.id)) return;
  savingIds.value = toggled(savingIds.value, item.id, true);
  errorKey.value = null;
  try {
    await action();
  } finally {
    savingIds.value = toggled(savingIds.value, item.id, false);
  }
}

function save(item: PickItem): Promise<void> {
  return withPending(item, async () => {
    try {
      item.entryId = (await learnApi.pickSave(item.id)).entryId;
      item.saved = true;
      practiceStep("pick", "saved");
      toast(t("web.translate.savedToDictionary"));
    } catch {
      errorKey.value = "web.learn.pick.stale";
    }
  });
}

function setSaved(item: PickItem, saved: boolean): Promise<void> {
  const entryId = item.entryId;
  if (entryId === null) return Promise.resolve();
  return withPending(item, async () => {
    try {
      await (saved ? api.restoreEntry(entryId) : api.removeEntry(entryId));
      removedIds.value = toggled(removedIds.value, item.id, !saved);
      toast(t(saved ? "web.translate.savedToDictionary" : "web.translate.removed"));
    } catch {
      errorKey.value = "web.common.error";
    }
  });
}

async function saveAll(): Promise<void> {
  const current = set.value;
  if (!current) return;
  try {
    const removed = current.items.filter((item) => removedIds.value.has(item.id));
    const { entries } = await learnApi.pickSaveAll(current.run.id);
    await Promise.all(removed.flatMap((item) => (item.entryId === null ? [] : [api.restoreEntry(item.entryId)])));
    for (const item of current.items) {
      item.saved = true;
      item.entryId = entries.find((entry) => entry.itemId === item.id)?.entryId ?? item.entryId;
    }
    removedIds.value = new Set();
    practiceStep("pick", "saved");
    toast(t("web.translate.savedToDictionary"));
  } catch {
    errorKey.value = "web.learn.pick.stale";
  }
}

// Left half-way, the stage opens on the same words: to pick them anew would cost another try.
interface Picked {
  lang: string;
  set: PickedSet;
  opened: PickSource | null;
  removed: number[];
}
if (stage) {
  const pickedToday = keptToday<Picked>("web.path.picked");
  const kept = pickedToday.read();
  if (kept?.lang === stage.lang) {
    set.value = kept.set;
    opened.value = kept.opened;
    removedIds.value = new Set(kept.removed);
  }
  watch(
    [set, removedIds],
    () => pickedToday.write(set.value && { lang: stage.lang, set: set.value, opened: opened.value, removed: [...removedIds.value] }),
    { deep: true },
  );
}

/** Null on the Ascent itself, and when the plan cannot be read: the topics are offered then. */
async function stepOfDay(code: string): Promise<PathSkill | null> {
  await pathSaved();
  const plan = await api.path().then(
    ({ languages }) => languages.find((item) => item.lang === code)?.plan,
    () => null,
  );
  return plan?.short ? skillOfDay(plan, placeIn(code)?.skill) : null;
}

onMounted(async () => {
  try {
    // With the learner's own topics, which stand above: arriving later, they would push the list down.
    const [listing, step] = await Promise.all([learnApi.pickPresets(), stage && stepOfDay(stage.lang), loadMe()]);
    daySkill.value = step;
    presets.value = listing.presets;
    noLanguage.value = listing.noLanguage;
    // Opened past the plan, its new words still count there: those of another language would not.
    if (!planLang && followsPath.value) lang.value = localStorage.getItem(PATH_LANG_KEY) ?? undefined;
    keepLangValid();
  } catch {
    errorKey.value = "web.common.error";
  } finally {
    loading.value = false;
  }
});
</script>
