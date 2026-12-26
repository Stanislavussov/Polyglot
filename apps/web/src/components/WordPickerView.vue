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
      <div v-if="languages.length > 1 && !stage">
        <label class="mb-1 block text-sm font-medium" for="pick-lang">{{ t("web.learn.pick.chooseLang") }}</label>
        <AppSelect id="pick-lang" :model-value="lang" @update:model-value="picker.chooseLang" :options="languages.map((option) => ({ value: option.code, label: option.name, lang: option.code }))" />
      </div>
      <button v-if="ofToday" type="button" class="card flex min-h-24 w-full items-center gap-4 text-left text-xl font-semibold state-layer" @click="picker.pick({ skill: ofToday.id })">
        <TopicIcon :slug="undefined" />
        <span class="min-w-0"><span class="block text-sm font-medium text-primary">{{ t("web.short.step") }}</span>{{ ofToday.title }}</span>
      </button>
      <section v-if="ownTopics.length > 0 && (!ofToday || othersAsked)" class="space-y-3" aria-labelledby="pick-own">
        <h2 id="pick-own" class="text-xl font-bold">{{ t("web.path.topics.mine") }}</h2>
        <ul class="grid gap-3 sm:grid-cols-2">
          <li v-for="(topic, index) in ownTopics" :key="topic" class="grid">
            <button type="button" class="card flex min-h-24 w-full items-center gap-4 text-left text-xl font-semibold state-layer" @click="picker.pick({ topic })">
              <TopicIcon :slug="topic" />
              <span class="min-w-0">{{ client.studyWay.topicName(topic) }}<span v-if="index === 0 && ownTopics.length > 1" class="block text-sm font-medium text-primary">{{ t("web.path.topics.day") }}</span></span>
            </button>
          </li>
        </ul>
        <h2 v-if="allTopics" class="pt-3 text-xl font-bold">{{ t("web.learn.pick.otherTopics") }}</h2>
      </section>
      <button v-if="!allTopics" type="button" class="btn-secondary max-md:w-full" @click="picker.askOthers">{{ t("web.learn.pick.otherTopics") }}</button>
      <ul v-if="allTopics" class="grid gap-3 sm:grid-cols-2">
        <li v-for="preset in presetsOffered(state)" :key="preset.id" class="grid">
          <!-- Room for two lines, so a deal of longer titles does not move the button below. -->
          <button type="button" class="card flex min-h-24 w-full items-center gap-4 text-left text-xl font-semibold state-layer" @click="picker.pick({ presetId: preset.id })">
            <TopicIcon :slug="preset.slug" />{{ preset.title }}
          </button>
        </li>
      </ul>
      <button v-if="allTopics && presetsShown(state).length > TOPICS_AT_ONCE" type="button" class="btn-secondary max-md:w-full" @click="picker.dealTopics">
        <RefreshCw class="size-5" aria-hidden="true" />{{ t("web.learn.pick.otherTopics") }}
      </button>
    </template>

    <MonsterLoader v-if="busy" compact :label="t('web.learn.pick.generating')" />
    <LimitNotice v-if="limit" :reason="limit.reason" :reset-at="limit.resetAt" />
    <p v-else-if="errorKey" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t(errorKey) }}</p>

    <section v-if="set && !busy" class="space-y-4" aria-live="polite">
      <h2 class="flex items-center gap-3 text-2xl font-semibold"><TopicIcon :slug="openedSlug(state)" />{{ set.run.title }}</h2>
      <!-- On the day's plan one button in one place: save, more words while the plan wants them, then on to the next task. -->
      <div v-if="stage" class="page-action flex gap-2">
        <button v-if="step === 'next' && !allSaved" type="button" class="btn-secondary" @click="picker.saveAll">{{ t("web.learn.pick.saveAll") }}</button>
        <a v-if="step === 'next'" ref="onward" class="btn-primary" :href="pathNext?.href" :aria-label="`${pathNext?.label}: ${pathNext?.title}`">{{ pathNext?.label }}</a>
        <button v-else-if="step === 'more'" type="button" class="btn-primary" @click="picker.more">{{ t("web.learn.pick.more") }}</button>
        <button v-else type="button" class="btn-primary" :disabled="allSaved" @click="picker.saveAll">{{ t("web.learn.pick.saveAll") }}</button>
      </div>
      <ul class="space-y-3">
        <li v-for="item in set.items" :key="item.id">
          <PickItemCard
            :item="item"
            :lang="set.run.lang.code"
            :native-lang="nativeLang"
            :audio="set.audio"
            :state="pickSaveState(state, item)"
            :pending="savingIds.has(item.id)"
            @save="picker.save(item)"
            @remove="picker.remove(item)"
            @restore="picker.restore(item)"
            @notice="(key) => toast(t(key))"
          />
        </li>
      </ul>
      <div v-if="stage" class="flex flex-wrap gap-2">
        <button type="button" class="btn-secondary" @click="picker.leaveSet">{{ t("web.learn.pick.otherTopics") }}</button>
        <button v-if="step !== 'more'" type="button" class="btn-secondary" @click="picker.more">{{ t("web.learn.pick.more") }}</button>
      </div>
      <!-- Right-handed thumb zone: the main action, more words, sits last on the right. -->
      <div v-else class="flex justify-end gap-2 max-md:contents">
        <button type="button" class="btn-secondary max-md:mt-4 max-md:w-full" @click="picker.leaveSet">{{ t("web.learn.pick.otherTopics") }}</button>
        <div class="block-action flex justify-end gap-2 max-md:mt-4">
          <button type="button" class="btn-secondary" :disabled="allSaved" @click="picker.saveAll">
            {{ t("web.learn.pick.saveAll") }}
          </button>
          <button type="button" class="btn-primary" @click="picker.more">{{ t("web.learn.pick.more") }}</button>
        </div>
      </div>
    </section>
  </section>
</template>

<script setup lang="ts">
import { RefreshCw } from "lucide-vue-next";
import BackLink from "./BackLink.vue";
import { computed, nextTick, onBeforeUnmount, onMounted, useTemplateRef, watch } from "vue";
import { allPicksSaved, createWordPicker, openedSlug, pickLanguages, pickSaveState, presetsOffered, presetsShown } from "../client/word-picker";
import { t } from "../vue/i18n";
import { client } from "../vue/client";
import { pathStageIn } from "../lib/path-stage";
import { settings } from "../vue/settings";
import { toast } from "../vue/toast";
import { TOPICS_AT_ONCE } from "../lib/topic-deal";
import { pathTitle } from "../vue/study-way";
import { fieldsOf, useScreen } from "../vue/use-screen";
import { useStore } from "../vue/use-store";
import AppSelect from "./AppSelect.vue";
import LimitNotice from "./LimitNotice.vue";
import MonsterLoader from "./MonsterLoader.vue";
import PickItemCard from "./PickItemCard.vue";
import TopicIcon from "./TopicIcon.vue";

/** `inSheet`: one of the first steps, over the page the learner is on; the sheet has the title and the way back. */
const props = defineProps<{ inSheet?: boolean }>();

/** Opened as a stage of the day: the words are for the language of that plan. */
const stage = props.inSheet ? null : pathStageIn(window.location.search);

const picker = useScreen(createWordPicker, { stage });
const state = useStore(picker);
const { loading, noLanguage, presets, lang, set, busy, empty, savingIds, limit, errorKey, othersAsked } = fieldsOf(picker);
const languages = computed(() => pickLanguages(state.value));
const allSaved = computed(() => allPicksSaved(state.value));
const ofToday = computed(picker.ofToday);
const ownTopics = computed(picker.ownTopics);
const allTopics = computed(picker.allTopics);
const step = computed(picker.step);
const pathNext = computed(() => client.dayPlace.get().next);
const nativeLang = computed(() => settings.value?.nativeLang ?? "");

const onward = useTemplateRef<HTMLElement>("onward");
const leadsOn = computed(() => stage !== null && set.value !== null && !busy.value && step.value === "next");
watch(leadsOn, async (now) => {
  client.dayPlace.takeOver(now);
  await nextTick();
  // The button that was pressed has gone, and the focus with it.
  if (now && document.activeElement === document.body) onward.value?.focus({ preventScroll: true });
});
onBeforeUnmount(() => {
  client.dayPlace.takeOver(false);
});

onMounted(picker.start);
</script>
