<template>
  <!-- One skill of the Path, played: the situation and three things to do, then the talk itself. -->
  <div class="space-y-4">
    <article class="card">
      <p class="text-base">{{ skill.scene }}</p>
      <h2 id="scene-aims" class="mt-5 text-xl font-bold">{{ t("web.path.scene.aims") }}</h2>
      <ul class="mt-2 space-y-1" aria-labelledby="scene-aims">
        <li v-for="(aim, index) in skill.aims" :key="aim" class="flex min-h-11 items-start gap-3 py-2.5 text-base">
          <ListMark :icon="AIM_ICONS[index]" :done="Boolean(scene.aims.value[index])" />
          <span class="min-w-0"><span :class="scene.aims.value[index] && 'text-ink-muted line-through'">{{ aim }}</span><span v-if="scene.aims.value[index]" class="sr-only"> – {{ t("web.path.done") }}</span></span>
        </li>
      </ul>
      <template v-if="!begun">
        <p class="mt-3 text-base text-ink-muted">{{ t("web.path.scene.intro") }}</p>
        <ToggleChip class="mt-4" :pressed="skill.done" @click="emit('tick', !skill.done)">{{ t("web.path.stepDone") }}</ToggleChip>
        <MentorNotice class="mt-4" :limit="scene.limit.value" :error-text="scene.errorText.value" />
        <div class="page-action mt-5 flex flex-wrap gap-3">
          <button type="button" class="btn-primary" :aria-label="nameOf(t('web.path.start'))" @click="press(start)">{{ t("web.path.start") }}<PaidBadge v-if="gate.gem" /></button>
        </div>
      </template>
      <div v-else class="mt-4 flex flex-wrap gap-3">
        <ToggleChip :pressed="skill.done" @click="emit('tick', !skill.done)">{{ t("web.path.stepDone") }}</ToggleChip>
        <button v-if="!scene.done.value" type="button" class="btn-secondary" :disabled="scene.busy.value" @click="press(start)">
          <RotateCcw class="size-5" aria-hidden="true" />{{ t("web.path.scene.again") }}
        </button>
      </div>
    </article>

    <ul v-if="begun" class="space-y-3" aria-live="polite">
      <li v-for="(line, index) in scene.lines.value" :key="index" :class="['flex flex-col gap-2', line.role === 'user' ? 'items-end' : 'items-start']">
        <div :class="['max-w-[85%] min-w-0 rounded-2xl px-4 py-3 text-base [overflow-wrap:anywhere]', line.role === 'user' ? 'bg-primary-soft text-primary-soft-fg' : 'bg-surface-muted']">
          <span v-if="line.role === 'user'" class="sr-only">{{ t("web.talk.you") }}: </span>
          <p class="whitespace-pre-line" :lang="lang">{{ line.content }}</p>
          <p v-if="line.meaning && translated.has(index)" class="mt-2 border-t border-line pt-2">{{ line.meaning }}</p>
        </div>
        <button v-if="line.meaning && !translated.has(index)" type="button" class="filter-reset -my-1 min-h-11" @click="translated.add(index)">{{ t("web.games.reveal") }}</button>
        <p v-if="line.better" class="max-w-[85%] text-base [overflow-wrap:anywhere]">
          <span class="text-sm text-ink-muted">{{ t("web.memes.better") }}: </span><span :lang="lang"><s>{{ line.better.said }}</s> → <b>{{ line.better.say }}</b></span>
        </p>
        <p v-for="aim in line.got ?? []" :key="aim" class="flex max-w-[85%] items-center gap-2 text-sm font-semibold">
          <Check class="size-5 shrink-0 text-primary" aria-hidden="true" />{{ skill.aims[aim] }}
        </p>
      </li>
      <li v-if="scene.busy.value" class="px-4" role="status"><ThinkingPulse :label="t('web.explore.thinking')" /></li>
    </ul>

    <article v-if="begun && scene.done.value" class="card" aria-labelledby="scene-done">
      <h2 id="scene-done" ref="ending" tabindex="-1" class="scroll-mt-20 text-2xl font-semibold outline-none">{{ t("web.path.scene.done") }}</h2>
      <p class="mt-2 text-base text-ink-muted">{{ t("web.path.scene.said") }}</p>
      <ul class="mt-3 space-y-3">
        <li v-for="(aim, index) in skill.aims" :key="aim" class="text-base [overflow-wrap:anywhere]">
          <span class="block text-sm text-ink-muted">{{ aim }}</span><span :lang="lang">{{ scene.aims.value[index] }}</span>
        </li>
      </ul>
      <template v-if="scene.words.value.length > 0">
        <h3 class="mt-5 text-xl font-bold">{{ t("web.explain.helpers") }}</h3>
        <ul class="mt-2 space-y-2">
          <SuggestedWord v-for="word in scene.words.value" :key="word.text" v-bind="suggested(word.text)" @save="saveWord(word.text)">{{ word.meaning }}</SuggestedWord>
        </ul>
      </template>
      <p v-if="left" class="mt-5 text-base font-semibold"><span class="block text-sm font-normal text-ink-muted">{{ t("web.rules.next") }}</span>{{ left.title }}</p>
      <p v-else class="mt-5 text-base font-semibold">{{ t("web.path.todayDone") }}</p>
      <div class="mt-5 flex flex-wrap gap-3">
        <div class="page-action">
          <a v-if="left" :href="left.href" class="btn-primary">{{ t("web.rules.next") }}</a>
          <a v-else href="/path/" class="btn-primary" @click="emit('open', $event, null)">{{ t("web.path.open") }}</a>
        </div>
        <a v-if="next" :href="skillHref(lang, next.id)" class="btn-secondary" @click="emit('open', $event, next.id)">{{ t("web.path.scene.next") }}</a>
        <button type="button" class="btn-secondary" @click="press(start)">{{ t("web.path.scene.again") }}</button>
      </div>
      <MentorNotice class="mt-4" :limit="scene.limit.value" :error-text="scene.errorText.value" />
    </article>

    <div v-else-if="begun" ref="box" class="space-y-4">
      <CardFold v-if="scene.hints.value.length > 0 && !scene.busy.value" :key="scene.lines.value.length" :icon="Lightbulb" :label="t('web.path.scene.hint')">
        <ul class="space-y-3">
          <li v-for="hint in scene.hints.value" :key="hint.text" class="text-base [overflow-wrap:anywhere]">
            <b :lang="lang">{{ hint.text }}</b><span class="block text-sm text-ink-muted">{{ hint.meaning }}</span>
          </li>
        </ul>
        <ul v-if="scene.words.value.length > 0" class="mt-4 space-y-2 border-t border-line pt-4">
          <SuggestedWord v-for="word in scene.words.value" :key="word.text" v-bind="suggested(word.text)" @save="saveWord(word.text)">{{ word.meaning }}</SuggestedWord>
        </ul>
      </CardFold>
      <ComposerCard
        id="scene-answer"
        ref="composer"
        v-model="answer"
        :placeholder="t('web.path.scene.answer', { language: languageName(lang) })"
        :submit-label="t('web.explore.send')"
        :max-length="MAX_MENTOR_QUESTION"
        :busy="scene.busy.value"
        @submit="press(say)"
      >
        <template #notice><MentorNotice :limit="scene.limit.value" :error-text="scene.errorText.value" /></template>
      </ComposerCard>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Check, Lightbulb, MessageCircle, MessageCircleMore, MessageCircleReply, RotateCcw } from "lucide-vue-next";
import { computed, nextTick, onMounted, reactive, ref, useTemplateRef } from "vue";
import { api } from "../lib/api";
import { t } from "../lib/i18n";
import { MAX_MENTOR_QUESTION } from "../lib/mentor-refusal";
import { featureAccess, showPlansFor, usePaidFeature } from "../lib/paid-features";
import { skillHref } from "../lib/path-stage";
import { languageName } from "../lib/settings-store";
import type { PathSkill, ScenePlayed } from "../lib/types";
import { usePathScene } from "../lib/use-path-scene";
import { useSaves } from "../lib/use-saves";
import CardFold from "./CardFold.vue";
import ComposerCard from "./ComposerCard.vue";
import ListMark from "./ListMark.vue";
import MentorNotice from "./MentorNotice.vue";
import PaidBadge from "./PaidBadge.vue";
import SuggestedWord from "./SuggestedWord.vue";
import ThinkingPulse from "./ThinkingPulse.vue";
import ToggleChip from "./ToggleChip.vue";

/** Three things to say, in any order. */
const AIM_ICONS = [MessageCircle, MessageCircleMore, MessageCircleReply];

/**
 * `next`: the skill to go on to; null: this was the last one still open. `left`: what the day still asks for besides a scene;
 * null: the day is done, and another scene is only offered.
 */
const props = defineProps<{ lang: string; skill: PathSkill; next: PathSkill | null; left: { href: string; title: string } | null }>();
const emit = defineEmits<{
  /** The learner says it is theirs, or takes that back. */
  tick: [done: boolean];
  begun: [];
  /** All three things are done. */
  played: [result: ScenePlayed];
  /** Null: the Path itself. */
  open: [event: MouseEvent, id: string | null];
}>();

const scene = usePathScene(props.lang, props.skill, { onLocked: showPlansFor, onDone: (result) => emit("played", result) });
onMounted(scene.tell);
const { gate, nameOf, press } = usePaidFeature("mentor", () => featureAccess("mentor"), showPlansFor);
const begun = computed(() => scene.lines.value.length > 0 || (scene.busy.value && !scene.done.value));
const answer = ref("");
const translated = reactive(new Set<number>());
const box = useTemplateRef<HTMLElement>("box");
const ending = useTemplateRef<HTMLElement>("ending");
const composer = useTemplateRef<InstanceType<typeof ComposerCard>>("composer");

async function start(): Promise<void> {
  translated.clear();
  answer.value = "";
  const opened = scene.begin();
  emit("begun");
  // The button pressed is gone with what it stood in.
  await nextTick();
  composer.value?.el?.focus({ preventScroll: true });
  if (await opened) await toLatest();
}

async function say(): Promise<void> {
  const text = answer.value;
  answer.value = "";
  if (!(await scene.say(text))) {
    if (answer.value === "") answer.value = text;
    return;
  }
  await toLatest();
}

async function toLatest(): Promise<void> {
  await nextTick();
  if (scene.done.value) ending.value?.focus({ preventScroll: true });
  (scene.done.value ? ending.value : box.value)?.scrollIntoView({ block: scene.done.value ? "start" : "nearest", behavior: "smooth" });
}

const saves = useSaves({ atOnce: true });
function suggested(word: string) {
  return { word, lang: props.lang, saved: saves.saved.value.has(word), saving: false, failed: saves.failed.value === word, limit: saves.limit.value };
}
function saveWord(word: string): void {
  void saves.save(word, () => api.savePathWord(props.lang, word));
}
</script>
