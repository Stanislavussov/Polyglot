<template>
  <!-- "Fix the phrase": the sentence as the learner said it, the slip marked; recall the fix, then check. -->
  <article class="card space-y-5" aria-live="polite">
    <p v-if="!card" ref="doneRef" tabindex="-1" class="text-xl outline-none">{{ t("web.mistakes.card.finished") }}</p>
    <template v-else>
      <p class="text-sm font-semibold uppercase tracking-wide text-ink-muted">{{ card.categoryLabel }}</p>
      <h2 ref="promptRef" tabindex="-1" class="text-xl font-semibold outline-none">{{ t("web.mistakes.card.prompt") }}</h2>
      <p class="text-2xl [overflow-wrap:anywhere]">
        <template v-for="(part, index) in contextParts" :key="index">
          <mark v-if="part.mistake" class="rounded bg-danger-soft px-1 text-danger">
            <span class="sr-only">{{ t("web.mistakes.card.wrongPart") }} </span>{{ part.text }}
          </mark>
          <template v-else>{{ part.text }}</template>
        </template>
      </p>

      <button v-if="!revealed" type="button" class="btn-primary" @click="reveal">{{ t("web.mistakes.card.show") }}</button>
      <template v-else>
        <div class="space-y-2 rounded-2xl bg-surface-muted px-4 py-3 [overflow-wrap:anywhere]">
          <p class="text-xl"><s>{{ card.fragment }}</s> → <b>{{ card.correction }}</b></p>
          <p class="text-base">{{ card.explanation }}</p>
          <p v-if="card.example" class="text-base text-ink-muted">{{ t("web.learn.grammar.example") }} <i>{{ card.example }}</i></p>
        </div>
        <p v-if="fixedNow" role="status" class="text-base font-semibold text-primary">{{ t("web.mistakes.card.fixedNow") }}</p>
        <div v-else class="flex flex-wrap gap-3" role="group" :aria-label="t('web.mistakes.card.prompt')">
          <button ref="knewRef" type="button" class="btn-primary" :disabled="busy" @click="practice.answer(true)">
            <Check class="size-4" aria-hidden="true" />{{ t("web.mistakes.card.knew") }}
          </button>
          <button type="button" class="btn-secondary" :disabled="busy" @click="practice.answer(false)">
            <X class="size-4" aria-hidden="true" />{{ t("web.mistakes.card.didnt") }}
          </button>
        </div>
      </template>
      <p v-if="failed" role="alert" class="text-sm text-danger">{{ t("web.common.error") }}</p>
    </template>
  </article>
</template>

<script setup lang="ts">
import { Check, X } from "lucide-vue-next";
import { computed, nextTick, ref } from "vue";
import { createMistakePractice } from "../client/mistakes";
import { t } from "../vue/i18n";
import type { MistakeCard } from "../lib/talk-types";
import { markMistakes } from "../lib/talk-transcript";
import { fieldsOf, useScreen } from "../vue/use-screen";

const props = defineProps<{ cards: readonly MistakeCard[] }>();
const emit = defineEmits<{ answered: [] }>();

const promptRef = ref<HTMLElement | null>(null);
const knewRef = ref<HTMLElement | null>(null);
const doneRef = ref<HTMLElement | null>(null);

const practice = useScreen(createMistakePractice, { cards: props.cards, onAnswered: () => emit("answered"), onNext: follow });
const { revealed, busy, failed, fixedNow } = fieldsOf(practice);
const card = computed(practice.card);
const contextParts = computed(() => {
  const current = card.value;
  if (!current) return [];
  return markMistakes(current.context, [{ id: current.id, fragment: current.fragment, correction: "", category: "", explanation: "", example: "" }]);
});

/** The next card replaces this one: focus follows, so a keyboard user never lands on nothing. */
async function follow(): Promise<void> {
  await nextTick();
  (card.value ? promptRef.value : doneRef.value)?.focus();
}

async function reveal(): Promise<void> {
  practice.reveal();
  await nextTick();
  knewRef.value?.focus();
}
</script>
