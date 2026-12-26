<template>
  <section>
    <h1 v-if="!inSheet" class="page-title">{{ t("web.welcome.title") }}</h1>

    <!-- Brought by a friend: one or two questions, then what the friend sent. -->
    <p v-if="inviter" class="mt-4 break-words text-base">{{ t(inviter.word ? "web.friends.wordFrom" : "web.friends.from", { name: inviter.name }) }}</p>
    <StepProgress v-else class="mt-4" :current="stepNumber(step)" :total="WELCOME_STEP_COUNT" />

    <p v-if="failed" role="alert" class="mt-4 rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>

    <div v-if="starting || !settings" class="card mt-6"><MonsterLoader compact :label="t('web.common.loading')" /></div>

    <div v-else-if="step === 'native'" class="card mt-6" role="group" :aria-labelledby="HEADING_ID">
      <h2 :id="HEADING_ID" ref="heading" tabindex="-1" class="text-xl font-bold outline-none">{{ t("web.welcome.native") }}</h2>
      <ul class="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <li v-for="language in settings.languages" :key="language.code">
          <button
            type="button"
            :class="choiceClass(language.code === settings.nativeLang)"
            :aria-pressed="language.code === settings.nativeLang"
            :disabled="busy"
            @click="welcome.chooseNative(language.code)"
          >
            <ChoiceFlag :code="language.code" :selected="language.code === settings.nativeLang" />
            <span class="min-w-0 flex-1 truncate">{{ language.name }}</span>
          </button>
        </li>
      </ul>
    </div>

    <div v-else-if="step === 'languages'" class="card mt-6" role="group" :aria-labelledby="HEADING_ID">
      <h2 :id="HEADING_ID" ref="heading" tabindex="-1" class="text-xl font-bold outline-none">{{ t("web.welcome.learning") }}</h2>
      <ul class="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <li v-for="language in welcome.learnable()" :key="language.code">
          <button
            type="button"
            :class="choiceClass(learning.includes(language.code))"
            :aria-pressed="learning.includes(language.code)"
            @click="welcome.toggle(language.code)"
          >
            <ChoiceFlag :code="language.code" :selected="learning.includes(language.code)" />
            <span class="min-w-0 flex-1 truncate">{{ language.name }}</span>
          </button>
        </li>
      </ul>
      <p v-if="tooMany" role="alert" class="mt-3 text-sm text-danger">{{ t("web.translate.maxLanguages", { max: MAX_LEARNING_LANGS }) }}</p>
      <div class="page-action mt-6 flex items-center justify-between gap-3">
        <button type="button" class="btn-secondary" :disabled="busy" @click="welcome.back('native')">{{ t("web.welcome.back") }}</button>
        <button type="button" class="btn-primary" :disabled="busy || learning.length === 0" @click="welcome.saveLearning">
          {{ t("web.welcome.next") }}
        </button>
      </div>
    </div>

    <div v-else-if="step === 'levels'" class="card mt-6" role="group" :aria-labelledby="HEADING_ID">
      <h2 :id="HEADING_ID" ref="heading" tabindex="-1" class="text-xl font-bold outline-none">{{ t("web.level.question") }}</h2>
      <GoalLevels :saving="busy" @update:saving="welcome.wait" class="mt-3" />
      <div class="page-action mt-6 flex items-center justify-between gap-3">
        <button type="button" class="btn-secondary" :disabled="busy" @click="welcome.back('languages')">{{ t("web.welcome.back") }}</button>
        <button type="button" class="btn-primary" :disabled="busy" @click="welcome.openDemo">{{ t("web.welcome.next") }}</button>
      </div>
    </div>

    <div v-else-if="step === 'demo'" class="mt-6" role="group" :aria-labelledby="HEADING_ID">
      <WelcomeDemo :words="hookWords" :prepared="demoCards">
        <h2 :id="HEADING_ID" ref="heading" tabindex="-1" class="text-xl font-bold outline-none">{{ t("web.welcome.demo") }}</h2>
      </WelcomeDemo>
      <div class="page-action mt-6 flex items-center justify-between gap-3">
        <button type="button" class="btn-secondary" :disabled="busy" @click="welcome.back('levels')">{{ t("web.welcome.back") }}</button>
        <button type="button" class="btn-primary" :disabled="busy" @click="welcome.finish">{{ t("web.welcome.finish") }}</button>
      </div>
    </div>

    <div v-else class="card mt-6">
      <p ref="heading" tabindex="-1" class="outline-none">{{ t("web.welcome.done") }}</p>
      <p v-if="trial" class="mt-4 flex items-start gap-3 rounded-2xl bg-primary-soft px-4 py-3 text-sm text-primary-soft-fg">
        <Gift class="mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <span>{{ t("web.welcome.trial", trial) }}</span>
      </p>
      <div class="page-action mt-6 flex justify-end">
        <button v-if="inSheet" type="button" class="btn-primary" @click="emit('done')">{{ t("web.common.done") }}</button>
        <a v-else :href="next" class="btn-primary">{{ t(next === "/translate/" ? "web.welcome.start" : "web.welcome.next") }}</a>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { Gift } from "lucide-vue-next";
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { createWelcome } from "../client/welcome";
import { MAX_LEARNING_LANGS } from "../lib/learning-langs";
import { returnPath } from "../lib/return-path";
import { stepNumber, WELCOME_STEP_COUNT } from "../lib/welcome-steps";
import { t } from "../vue/i18n";
import { settings } from "../vue/settings";
import { fieldsOf, useScreen } from "../vue/use-screen";
import ChoiceFlag from "./ChoiceFlag.vue";
import GoalLevels from "./GoalLevels.vue";
import MonsterLoader from "./MonsterLoader.vue";
import StepProgress from "./StepProgress.vue";
import WelcomeDemo from "./WelcomeDemo.vue";

/** `inSheet`: whoever skipped these steps takes them over the page they are on; the sheet has the title. */
const props = defineProps<{ inSheet?: boolean }>();
const emit = defineEmits<{ done: [] }>();

const HEADING_ID = "welcome-step-heading";

const next = returnPath(window.location.search);
const welcome = useScreen(createWelcome, { next, inSheet: props.inSheet });
const { step, starting, learning, tooMany, busy, failed, hookWords, demoCards, trial, inviter } = fieldsOf(welcome);
const heading = ref<HTMLElement | null>(null);

const choiceClass = (selected: boolean): (string | false)[] => [
  "choice min-h-12 w-full gap-2.5 pl-3 pr-2 text-base font-medium disabled:cursor-not-allowed disabled:opacity-60",
  selected && "choice-on",
];

// A new step replaces the whole card: moving focus to its question tells a screen reader what changed.
watch(step, async () => {
  await nextTick();
  heading.value?.focus();
});

onMounted(welcome.load);
</script>
