<template>
  <div v-if="visible" class="space-y-4 border-t border-line pt-3">
    <div v-if="notices && hasNotice" :id="`${uid}-notice`" tabindex="-1">
      <ExploreNotice :notice="notice" />
    </div>

    <form v-if="panel === 'clarify'" class="space-y-2" @submit.prevent="clarify">
      <label class="text-sm" :for="`${uid}-clarify`">{{ t("web.explore.clarifyPrompt") }}</label>
      <input :id="`${uid}-clarify`" v-model="clarifyText" class="field" maxlength="200" autocomplete="off" />
      <div class="flex gap-2">
        <button type="submit" class="btn-primary" :disabled="busy !== null || clarifyText.trim() === ''">
          {{ busy === "clarify" ? t("web.translate.working") : t("web.explore.clarifySubmit") }}
        </button>
        <button type="button" class="btn-secondary" @click="close">{{ t("web.explore.cancel") }}</button>
      </div>
    </form>

    <section v-if="panel === 'mentor'" class="space-y-3" aria-live="polite">
      <p v-if="thread.length === 0" class="text-base">{{ t("web.explore.mentorPrompt", { text: headword }) }}</p>
      <MentorTurns v-if="thread.length > 0 || busy === 'mentor'" :turns="thread" :busy="busy === 'mentor'" />
      <form class="space-y-2" @submit.prevent="ask(question)">
        <label class="sr-only" :for="`${uid}-question`">{{ t("web.explore.questionPlaceholder") }}</label>
        <textarea
          :id="`${uid}-question`"
          v-model="question"
          class="field min-h-20 resize-y"
          rows="2"
          :maxlength="MAX_EXPLORE_QUESTION"
          :placeholder="t('web.explore.questionPlaceholder')"
          @keydown.enter.exact.prevent="ask(question)"
        />
        <div class="flex flex-wrap gap-2">
          <button type="submit" class="btn-primary" :disabled="busy !== null || question.trim() === ''">
            {{ t("web.explore.send") }}
          </button>
          <button v-if="thread.length === 0" type="button" class="btn-secondary" :disabled="busy !== null" @click="ask(null)">
            {{ t("web.explore.explain") }}
          </button>
        </div>
      </form>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, useId, watch } from "vue";
import { bringIntoView } from "../lib/bring-into-view";
import { t } from "../lib/i18n";
import { MAX_EXPLORE_QUESTION, type RevealTarget, type WordExplore } from "../lib/use-word-explore";
import ExploreNotice from "./ExploreNotice.vue";
import MentorTurns from "./MentorTurns.vue";

/** `notices: false`: the place shows them itself, by its own question box (the dictionary's "Ask" page). */
const props = withDefaults(defineProps<{ explore: WordExplore; notices?: boolean }>(), { notices: true });

// One composition per card for its whole life, so its refs can sit at the top level and unwrap in the template.
const { panel, busy, thread, question, clarifyText, notice, noticeAt, headword, revealed, ask, clarify, close } = props.explore;

// Several cards share a page (the dictionary, picked words): every id is the card's own.
const uid = useId();

const hasNotice = computed(() => noticeAt.value === "panel" && (notice.value.lockedHint || !!notice.value.limit || !!notice.value.errorKey));
const visible = computed(() => panel.value !== null || (props.notices && hasNotice.value));

const TARGET: Record<Exclude<RevealTarget, "etymology">, string> = { clarify: "clarify", mentor: "question", notice: "notice" };

// Picked from a menu, what an action opens sits below the whole card: bring it to the learner.
watch(revealed, (request) => {
  if (request && request.what !== "etymology") bringIntoView(`${uid}-${TARGET[request.what]}`, "center");
});
</script>
