<template>
  <section ref="page" tabindex="-1" class="scroll-mt-24 space-y-4 outline-none">
    <template v-if="scene">
      <BackLink inside href="/path/" :label="t(pathTitle)" @click="go($event, null)" />
      <h1 class="page-title">{{ scene.skill.title }}</h1>
      <p v-if="failed" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
      <PathScene
        :key="`${scene.lang}/${scene.skill.id}`"
        :lang="scene.lang"
        :skill="scene.skill"
        :next="scene.next"
        :left="scene.left"
        @tick="path.tick"
        @begun="path.begun"
        @played="path.played"
        @open="go"
      />
    </template>
    <template v-else>
      <h1 v-if="!inSheet" class="page-title">{{ t(path.offered() && (!path.free() || shortOpen) ? pathTitle : "web.nav.progress") }}</h1>

      <LevelTest v-if="testing" :key="testing" :lang="testing" :in-sheet="inSheet" @done="path.tested" @close="path.leaveTest" />
      <template v-else>
        <template v-if="path.asking() || changing">
          <BackLink v-if="!path.asking()" inside href="/path/" :label="t(pathTitle)" @click.prevent="path.stay" />
          <PathChoice :declined="path.free()" @choose="path.decide" />
        </template>
        <template v-else-if="path.offered()">
          <p v-if="failed" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
          <button v-if="failed && !languages" type="button" class="btn-secondary" @click="path.plans.load">{{ t("web.common.retry") }}</button>
          <div v-else-if="!languages || !path.friendsKnown()" class="space-y-4" role="status" :aria-label="t('web.common.loading')">
            <div v-for="height in ['h-24', 'h-40', 'h-64']" :key="height" class="card"><div :class="['skeleton rounded-xl', height]" /></div>
          </div>
          <p v-else-if="!current" class="card text-base text-ink-muted">{{ t("web.path.level.none") }}</p>
          <template v-else>
            <div v-if="languages.length > 1 && !arrived && !topicsOpen && !shortOpen" class="flex flex-wrap gap-2">
              <ToggleChip v-for="item in languages" :key="item.lang" :pressed="item.lang === current.lang" @click="path.choose(item.lang)">
                <LangFlag :code="item.lang" />{{ languageName(item.lang) }}
              </ToggleChip>
            </div>
            <PathTopics v-if="topicsOpen" :setting-out="arrived" @next="path.openPlan" />
            <template v-else-if="path.pickingShort() && current.plan">
              <BackLink inside href="/path/" :label="t('web.path.choice.title')" @click.prevent="path.chooseWay" />
              <PathShort :key="current.lang" :plan="current.plan" @choose="path.walk" />
            </template>
            <PathShortOver v-else-if="current.plan?.short?.over" :plan="current.plan" @ascent="path.decide('ascent')" @again="path.openShort" @free="path.decide('free')" />
            <PathResult
              v-else-if="arrived && current.level && current.plan"
              :in-sheet="inSheet"
              :lang="current.lang"
              :level="current.level"
              :plan="current.plan"
              @save="path.save"
              @reload="path.plans.load"
              @next="path.goOn"
            />
            <PathPlan
              v-else-if="current.level && current.plan"
              :key="current.lang"
              :lang="current.lang"
              :level="current.level"
              :plan="current.plan"
              :tested="current.tested"
              :opens-at="current.opensAt"
              @save="path.save"
              @reload="path.plans.load"
              @test="path.test"
              @topics="path.openTopics"
              @leave="path.chooseWay"
              @open="go"
            />
            <template v-else>
              <BackLink inside href="/path/" :label="t('web.path.choice.title')" @click.prevent="path.chooseWay" />
              <PathStart :busy="saving" @test="path.test" @beginner="path.begin" />
            </template>
          </template>
        </template>
        <!-- For whoever has no plan here; with one, the figures and rewards are a page away and the day stands alone. -->
        <DoneSoFar v-if="path.showsDone()" />
      </template>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from "vue";
import { createPath } from "../client/path";
import { openAddress } from "../dom/came-from";
import { t } from "../vue/i18n";
import { isPlainClick } from "../lib/navigation";
import { skillHref } from "../lib/path-stage";
import { languageName } from "../vue/settings";
import { pathTitle } from "../vue/study-way";
import { fieldsOf, useScreen } from "../vue/use-screen";
import BackLink from "./BackLink.vue";
import DoneSoFar from "./DoneSoFar.vue";
import LangFlag from "./LangFlag.vue";
import LevelTest from "./LevelTest.vue";
import PathChoice from "./PathChoice.vue";
import PathPlan from "./PathPlan.vue";
import PathResult from "./PathResult.vue";
import PathScene from "./PathScene.vue";
import PathShort from "./PathShort.vue";
import PathShortOver from "./PathShortOver.vue";
import PathStart from "./PathStart.vue";
import PathTopics from "./PathTopics.vue";
import ToggleChip from "./ToggleChip.vue";

/**
 * The way in is one: how to study, where the learner stands, the level found with the goal and the pace, the topics, the plan. A short
 * route asks less: how to study, where the learner stands, for how many days. What is known already is not asked again.
 * `inSheet`: one of the first steps, over the page the learner is on; the sheet has the title.
 */
const props = defineProps<{ inSheet?: boolean }>();
const emit = defineEmits<{ done: [] }>();

const page = ref<HTMLElement | null>(null);
const path = useScreen(createPath, { inSheet: props.inSheet, onTurn: turnTo, onDone: () => emit("done") });
const { testing, arrived, changing, saving, shortOpen, topicsOpen } = fieldsOf(path);
const { languages, failed } = fieldsOf(path.plans);
const current = computed(path.current);
const scene = computed(path.scene);

/** The skill whose scene is open: `/path/?lang=en&skill=B2.2.1`. */
function readPlace(): void {
  if (props.inSheet || window.location.pathname !== "/path/") return;
  const query = new URLSearchParams(window.location.search);
  const [lang, id] = [query.get("lang"), query.get("skill")];
  path.open(lang && id ? { lang, id } : null);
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

onMounted(() => {
  window.addEventListener("popstate", readPlace);
  readPlace();
});
onUnmounted(() => window.removeEventListener("popstate", readPlace));

/** A new screen starts at its top, with the focus on its heading. */
async function turnTo(heading?: string): Promise<void> {
  await nextTick();
  page.value?.scrollIntoView({ block: "start" });
  ((heading && document.getElementById(heading)) || page.value)?.focus({ preventScroll: true });
}
</script>
