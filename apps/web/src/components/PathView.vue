<template>
  <section ref="page" tabindex="-1" class="scroll-mt-24 space-y-4 outline-none">
    <template v-if="scene">
      <BackLink inside href="/path/" :label="t('web.learn.hub.path.title')" @click="go($event, null)" />
      <h1 class="page-title">{{ scene.skill.title }}</h1>
      <p v-if="failed" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
      <PathScene
        :key="`${scene.lang}/${scene.skill.id}`"
        :lang="scene.lang"
        :skill="scene.skill"
        :next="scene.next"
        :left="scene.left"
        @tick="tick"
        @begun="begun"
        @played="played"
        @open="go"
      />
    </template>
    <template v-else>
      <h1 v-if="!inSheet" class="page-title">{{ t(open && !free ? "web.learn.hub.path.title" : "web.nav.progress") }}</h1>

      <LevelTest v-if="testing" :key="testing" :lang="testing" :in-sheet="inSheet" @done="show(testing)" @close="testing = null" />
      <template v-else>
        <PathChoice v-if="asking" :declined="free" @choose="decide" />
        <template v-else-if="open">
          <p v-if="failed" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
          <button v-if="failed && !languages" type="button" class="btn-secondary" @click="load">{{ t("web.common.retry") }}</button>
          <div v-else-if="!languages || !friendsKnown" class="space-y-4" role="status" :aria-label="t('web.common.loading')">
            <div v-for="height in ['h-24', 'h-40', 'h-64']" :key="height" class="card"><div :class="['skeleton rounded-xl', height]" /></div>
          </div>
          <p v-else-if="!current" class="card text-base text-ink-muted">{{ t("web.path.level.none") }}</p>
          <template v-else>
            <div v-if="languages.length > 1 && !arrived && !topicsOpen" class="flex flex-wrap gap-2">
              <ToggleChip v-for="item in languages" :key="item.lang" :pressed="item.lang === current.lang" @click="choose(item.lang)">
                <LangFlag :code="item.lang" />{{ languageName(item.lang) }}
              </ToggleChip>
            </div>
            <PathTopics v-if="topicsOpen" :setting-out="arrived" @next="openPlan" />
            <PathResult
              v-else-if="arrived && current.level && current.plan"
              :in-sheet="inSheet"
              :lang="current.lang"
              :level="current.level"
              :plan="current.plan"
              @save="save"
              @reload="load"
              @next="myTopics.length > 0 ? openPlan() : openTopics()"
            />
            <PathPlan
              v-else-if="current.level && current.plan"
              :key="current.lang"
              :lang="current.lang"
              :level="current.level"
              :plan="current.plan"
              :opens-at="current.opensAt"
              @save="save"
              @reload="load"
              @test="testing = current.lang"
              @topics="openTopics"
              @leave="decide(false)"
              @play="setOut(current)"
              @open="go"
            />
            <PathStart v-else :busy="saving" @test="testing = current.lang" @beginner="begin(current.lang)" />
          </template>
        </template>
        <!-- Under the plan, so it comes after it: otherwise the plan would push it down. Not beside a question of the way in. -->
        <DoneSoFar v-if="settled && !inSheet && !(settingOut || arrived || topicsOpen)" />
      </template>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from "vue";
import { openAddress } from "../lib/came-from";
import { companions, loadCompanions } from "../lib/climb-together";
import { markStep } from "../lib/first-steps";
import { t } from "../lib/i18n";
import { me } from "../lib/me-store";
import { isPlainClick } from "../lib/navigation";
import { featureAccess } from "../lib/paid-features";
import { refreshAfterWrites } from "../lib/server-writes";
import { choosePath } from "../lib/path-choice";
import { rememberPlace } from "../lib/path-place";
import { nextStage, PATH_LANG_KEY, pathSkills, skillAfter, skillHref, stageHref } from "../lib/path-stage";
import { myTopics } from "../lib/path-topics";
import { languageName } from "../lib/settings-store";
import type { PathLanguage, ScenePlayed } from "../lib/types";
import { usePath } from "../lib/use-path";
import BackLink from "./BackLink.vue";
import DoneSoFar from "./DoneSoFar.vue";
import LangFlag from "./LangFlag.vue";
import LevelTest from "./LevelTest.vue";
import PathChoice from "./PathChoice.vue";
import PathPlan from "./PathPlan.vue";
import PathResult from "./PathResult.vue";
import PathScene from "./PathScene.vue";
import PathStart from "./PathStart.vue";
import PathTopics from "./PathTopics.vue";
import ToggleChip from "./ToggleChip.vue";

/**
 * The way in is one: how to study, where the learner stands, the level found with the goal and the pace, the topics, the plan. What
 * is known already is not asked again.
 * `inSheet`: one of the first steps, over the page the learner is on; the sheet has the title.
 */
const props = defineProps<{ inSheet?: boolean }>();
const emit = defineEmits<{ done: [] }>();

const { languages, failed, load, refresh, save, askAdvice, beginner, levelFound } = usePath();
/** The plan is being tried out by a few; what was done is for everyone. */
const open = computed(() => featureAccess("path") === "ok");
const free = computed(() => me.value?.learnsByPath === false);
/** Whoever studies freely finds the way back here; the others are asked once. A plan in use is an answer too. */
const asking = computed(() => {
  if (!open.value || !me.value) return false;
  if (typeof me.value.learnsByPath === "boolean") return free.value;
  if (props.inSheet && me.value.firstSteps?.planBegun === false) return true;
  return languages.value !== null && languages.value.length > 0 && !languages.value.some(({ plan }) => plan);
});
const page = ref<HTMLElement | null>(null);
const testing = ref<string | null>(null);
/** The level was found a moment ago. */
const arrived = ref(false);
const topicsOpen = ref(false);
const saving = ref(false);
const chosen = ref(localStorage.getItem(PATH_LANG_KEY));
const current = computed(() => languages.value?.find(({ lang }) => lang === chosen.value) ?? languages.value?.[0] ?? null);

function choose(lang: string): void {
  chosen.value = lang;
  localStorage.setItem(PATH_LANG_KEY, lang);
}

/** The skill whose scene is open: `/path/?lang=en&skill=B2.2.1`. An address with no such skill in it is the Path itself. */
const opened = ref<{ lang: string; id: string } | null>(null);
const scene = computed(() => {
  const plan = open.value && languages.value?.find(({ lang }) => lang === opened.value?.lang)?.plan;
  const skill = plan && pathSkills(plan).find(({ id }) => id === opened.value?.id);
  if (!plan || !skill || !opened.value) return null;
  const { lang } = opened.value;
  const task = nextStage(plan, "practice");
  const left = task && { href: stageHref(lang, plan, task.id), title: t(`web.path.task.${task.id}`, { count: task.count, target: task.target }) };
  return { lang, plan, skill, next: skillAfter(plan, skill.id), left };
});

function readPlace(): void {
  if (props.inSheet || window.location.pathname !== "/path/") return;
  const query = new URLSearchParams(window.location.search);
  const [lang, id] = [query.get("lang"), query.get("skill")];
  opened.value = lang && id ? { lang, id } : null;
  if (opened.value) choose(opened.value.lang);
}

/** From the sheet over another page the link simply leads to the Path. */
async function go(event: MouseEvent, id: string | null): Promise<void> {
  const lang = scene.value?.lang ?? current.value?.lang;
  if (props.inSheet || !lang || !isPlainClick(event)) return;
  event.preventDefault();
  openAddress(id ? skillHref(lang, id) : "/path/");
  readPlace();
  window.scrollTo({ top: 0 });
  await nextTick();
  page.value?.focus({ preventScroll: true });
}

function tick(done: boolean): void {
  if (scene.value) void save({ lang: scene.value.lang, skill: { id: scene.value.skill.id, done } });
}

/** Coming back leads to the scene that was begun, not to the first open one. */
function begun(): void {
  if (!scene.value) return;
  rememberPlace({ lang: scene.value.lang, task: "practice", skill: scene.value.skill.id });
  setOut(scene.value);
}

/** The scene and a game are parts of the day like the others and set its plan going. Over other pages the bar does it. */
function setOut(day: Pick<PathLanguage, "lang" | "plan"> | null): void {
  if (!day?.plan || day.plan.started) return;
  markStep("planBegun");
  void save({ lang: day.lang, started: true });
}

function played(result: ScenePlayed): void {
  if (scene.value) void save({ lang: scene.value.lang, skill: { id: scene.value.skill.id, done: true }, practicedToday: true, scene: result });
}

onMounted(() => {
  window.addEventListener("popstate", readPlace);
  readPlace();
});
onUnmounted(() => window.removeEventListener("popstate", readPlace));

/** Read first, then swap: the old card must not flash between the last question and the result. */
async function show(lang: string): Promise<void> {
  await levelFound();
  choose(lang);
  testing.value = null;
  arrived.value = true;
  await turnTo("path-level");
}

function openTopics(): Promise<void> {
  topicsOpen.value = true;
  return turnTo("path-topics");
}

function openPlan(): Promise<void> {
  arrived.value = false;
  topicsOpen.value = false;
  return turnTo("path-today");
}

/** A new screen starts at its top, with the focus on its heading. */
async function turnTo(heading?: string): Promise<void> {
  await nextTick();
  page.value?.scrollIntoView({ block: "start" });
  ((heading && document.getElementById(heading)) || page.value)?.focus({ preventScroll: true });
}

async function begin(lang: string): Promise<void> {
  saving.value = true;
  if (await beginner(lang)) await show(lang);
  saving.value = false;
}

async function decide(on: boolean): Promise<void> {
  void choosePath(on);
  if (!on && props.inSheet) return emit("done");
  await turnTo();
}

refreshAfterWrites(refresh);

// Once an opening: were the answer to say again that it is time, nobody may be asked in a circle.
const asked = new Set<string>();
watch(
  () => (current.value?.plan?.summariesDue.length && !props.inSheet ? current.value.lang : null),
  (lang) => {
    if (!lang || asked.has(lang)) return;
    asked.add(lang);
    void askAdvice(lang);
  },
  { immediate: true },
);

/** Chosen, with the level of this language still to be found. */
const settingOut = computed(() => open.value && !asking.value && current.value !== null && !current.value.plan);
/** Who the learner is may come after the page; until then nobody knows whether there is a plan above the figures. */
const settled = computed(() => me.value !== null && (!open.value || asking.value || (languages.value !== null && friendsKnown.value) || failed.value));

/** Their card stands in the middle of the plan: coming after it, it would push the rest down. */
const friendsKnown = ref(props.inSheet || companions.value !== null);
async function loadAll(): Promise<void> {
  if (!props.inSheet) void loadCompanions().then(() => (friendsKnown.value = true));
  if (!languages.value) await load();
}
watch(() => open.value && !asking.value, (now) => now && loadAll(), { immediate: true });
</script>
