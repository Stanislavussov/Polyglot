<template>
  <section ref="page" tabindex="-1" class="scroll-mt-24 space-y-4 outline-none">
    <h1 v-if="!inSheet" class="page-title">{{ t(open && !free ? "web.learn.hub.path.title" : "web.nav.progress") }}</h1>

    <LevelTest v-if="testing" :key="testing" :lang="testing" :in-sheet="inSheet" @done="show(testing)" @close="testing = null" />
    <template v-else>
      <PathChoice v-if="asking" :declined="free" @choose="decide" />
      <template v-else-if="open">
        <p v-if="failed" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
        <button v-if="failed && !languages" type="button" class="btn-secondary" @click="load">{{ t("web.common.retry") }}</button>
        <div v-else-if="!languages" class="space-y-4" role="status" :aria-label="t('web.common.loading')">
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
            @checkup="(day, answer) => answerCheckup(current?.lang ?? '', day, answer)"
            @reload="load"
            @test="testing = current.lang"
            @topics="openTopics"
            @leave="decide(false)"
          />
          <PathStart v-else :busy="saving" @test="testing = current.lang" @beginner="begin(current.lang)" />
        </template>
      </template>
      <!-- Under the plan, so it comes after it: otherwise the plan would push it down. Not beside a question of the way in. -->
      <DoneSoFar v-if="settled && !inSheet && !(settingOut || arrived || topicsOpen)" />
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { api } from "../lib/api";
import { t } from "../lib/i18n";
import { me } from "../lib/me-store";
import { featureAccess } from "../lib/paid-features";
import { refreshAfterWrites } from "../lib/server-writes";
import { choosePath } from "../lib/path-choice";
import { PATH_LANG_KEY } from "../lib/path-stage";
import { myTopics } from "../lib/path-topics";
import { languageName } from "../lib/settings-store";
import { usePath } from "../lib/use-path";
import DoneSoFar from "./DoneSoFar.vue";
import LangFlag from "./LangFlag.vue";
import LevelTest from "./LevelTest.vue";
import PathChoice from "./PathChoice.vue";
import PathPlan from "./PathPlan.vue";
import PathResult from "./PathResult.vue";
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

const { languages, failed, load, refresh, save, answerCheckup, beginner, levelFound } = usePath();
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

// Nobody waits for it and nothing depends on it: what it finds is on the plan from tomorrow. The server lets one a day through.
watch(() => current.value?.plan?.checkupDue && current.value.lang, (lang) => lang && void api.checkProgress(lang).catch(() => undefined));

/** Chosen, with the level of this language still to be found. */
const settingOut = computed(() => open.value && !asking.value && current.value !== null && !current.value.plan);
/** Who the learner is may come after the page; until then nobody knows whether there is a plan above the figures. */
const settled = computed(() => me.value !== null && (!open.value || asking.value || languages.value !== null || failed.value));
watch(() => open.value && !asking.value, (now) => now && !languages.value && load(), { immediate: true });
</script>
