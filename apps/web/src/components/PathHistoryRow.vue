<template>
  <li>
    <!-- A tick made by hand has nothing to open, so it does not look as if it had. -->
    <p v-if="item.kind === 'step'" class="flex min-h-12 items-start gap-3 py-3 text-base font-medium">
      <ListMark :icon="icon" />
      <span class="min-w-0">{{ label }}<span class="block text-sm font-normal text-ink-muted">{{ named(t("web.path.stepDone")) }}</span></span>
    </p>
    <CardFold v-else plain :icon="icon" :label="label">
      <div class="space-y-3 pb-2 text-base [overflow-wrap:anywhere] sm:pl-8">
        <p v-if="named()" class="text-sm text-ink-muted">{{ named() }}</p>
        <p v-if="'words' in item">{{ item.words.join(" · ") }}</p>
        <p v-else-if="item.kind !== 'scene'" class="max-w-prose">{{ item.text }}</p>
        <template v-else>
          <SceneTalk v-if="item.lines.length > 0" :lines="item.lines" :lang="item.lang" :aims="[]" />
          <template v-else>
            <p v-for="{ aim, said } in item.aims" :key="aim"><span class="block text-sm text-ink-muted">{{ aim }}</span><span :lang="item.lang">{{ said }}</span></p>
            <div v-if="item.better.length > 0">
              <p class="text-sm text-ink-muted">{{ t("web.memes.better") }}</p>
              <p v-for="(better, index) in item.better" :key="index" :lang="item.lang"><s>{{ better.said }}</s> → <b>{{ better.say }}</b></p>
            </div>
          </template>
          <a :href="skillHref(item.lang, item.skill)" class="btn-secondary">{{ t("web.path.scene.again") }}</a>
        </template>
      </div>
    </CardFold>
  </li>
</template>

<script setup lang="ts">
import { CalendarCheck, Flag, ListChecks } from "lucide-vue-next";
import { computed } from "vue";
import { t } from "../lib/i18n";
import { SKILL_ICON, TASK_ICON } from "../lib/path-icons";
import { skillHref } from "../lib/path-stage";
import { languageName } from "../lib/settings-store";
import type { PathHistoryItem } from "../lib/types";
import CardFold from "./CardFold.vue";
import ListMark from "./ListMark.vue";
import SceneTalk from "./SceneTalk.vue";

/** `namesLanguage`: the learner climbs in more than one. */
const props = defineProps<{ item: PathHistoryItem; namesLanguage: boolean }>();

const WORD_ICON = { repeated: TASK_ICON.review, saved: TASK_ICON.words, learnt: TASK_ICON.learn };

const icon = computed(() => {
  const { item } = props;
  if ("words" in item) return WORD_ICON[item.kind];
  if ("skill" in item) return SKILL_ICON[item.skill] ?? Flag;
  return item.kind === "level" ? ListChecks : CalendarCheck;
});
const label = computed(() => {
  const { item } = props;
  if ("words" in item) return t(`web.path.history.${item.kind}`, { n: item.words.length });
  if ("title" in item) return item.title;
  return t(`web.path.summary.${item.kind}`);
});

/** With the language before it, where there is more than one. */
function named(text = ""): string {
  const { item, namesLanguage } = props;
  return [namesLanguage && "lang" in item ? languageName(item.lang) : "", text].filter(Boolean).join(" · ");
}
</script>
