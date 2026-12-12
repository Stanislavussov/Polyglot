<template>
  <div v-if="visible" class="space-y-4 border-t border-line pt-3">
    <!-- One control for every word: a saved story opens at once, a missing one is fetched on first open. -->
    <details v-if="eligible" :id="`${uid}-etymology`" class="group scroll-mt-20 md:scroll-mt-6" :open="etymologyOpen" @toggle="onToggle">
      <summary class="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold text-ink-muted hover:text-ink">
        <History class="size-4" aria-hidden="true" />{{ t("web.dictionary.askEtymology") }}
        <ChevronDown class="size-4 transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <MonsterLoader v-if="busy === 'etymology'" inline :label="t('web.ask.etymologyLoading')" />
      <p v-else-if="etymology" class="whitespace-pre-line pb-1 text-base">{{ etymology }}</p>
    </details>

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
import { ChevronDown, History } from "lucide-vue-next";
import { computed, useId, watch } from "vue";
import { t } from "../lib/i18n";
import { MAX_EXPLORE_QUESTION, type RevealTarget, type WordExplore } from "../lib/use-word-explore";
import ExploreNotice from "./ExploreNotice.vue";
import MentorTurns from "./MentorTurns.vue";
import MonsterLoader from "./MonsterLoader.vue";

/** `notices: false`: the place shows them itself, by its own question box (the dictionary's "Ask" page). */
const props = withDefaults(defineProps<{ explore: WordExplore; notices?: boolean }>(), { notices: true });

// One composition per card for its whole life, so its refs can sit at the top level and unwrap in the template.
const { panel, busy, etymology, etymologyOpen, eligible, thread, question, clarifyText, notice, headword, revealed, loadEtymology, ask, clarify, close } =
  props.explore;

// Several cards share a page (the dictionary, picked words): every id is the card's own.
const uid = useId();

const hasNotice = computed(() => notice.value.lockedHint || !!notice.value.limit || !!notice.value.errorKey);
const visible = computed(() => eligible.value || panel.value !== null || (props.notices && hasNotice.value));

const TARGET: Record<RevealTarget, string> = { clarify: "clarify", mentor: "question", etymology: "etymology", notice: "notice" };

// Picked from a menu, what an action opens sits below the whole card: bring it to the learner, after the menu's close,
// which otherwise takes focus (and the page) back to its trigger.
watch(revealed, (request) => {
  if (!request) return;
  window.setTimeout(() => {
    const target = document.getElementById(`${uid}-${TARGET[request.what]}`);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // A long history opens from its first line: centred, its start sat above the screen.
    target?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: request.what === "etymology" ? "start" : "center" });
    // A fold takes focus on its summary, the part a keyboard can reach.
    const focusable = target instanceof HTMLDetailsElement ? target.querySelector("summary") : target;
    focusable?.focus({ preventScroll: true });
  }, 150);
});

function onToggle(event: Event): void {
  const open = (event.target as HTMLDetailsElement).open;
  if (open === etymologyOpen.value) return;
  if (open) void loadEtymology();
  else etymologyOpen.value = false;
}
</script>
