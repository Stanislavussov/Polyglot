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
          <button ref="knewRef" type="button" class="btn-primary" :disabled="busy" @click="answer(true)">
            <Check class="size-4" aria-hidden="true" />{{ t("web.mistakes.card.knew") }}
          </button>
          <button type="button" class="btn-secondary" :disabled="busy" @click="answer(false)">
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
import { computed, nextTick, onMounted, ref } from "vue";
import { t } from "../vue/i18n";
import { practiceStep } from "../vue/practice-log";
import type { MistakeCard } from "../lib/talk-types";
import { talkApi } from "../platform/talk-api";
import { markMistakes } from "../lib/talk-transcript";

const props = defineProps<{ cards: MistakeCard[] }>();
const emit = defineEmits<{ answered: [] }>();

const index = ref(0);
const revealed = ref(false);
const busy = ref(false);
const failed = ref(false);
const fixedNow = ref(false);
const promptRef = ref<HTMLElement | null>(null);
const knewRef = ref<HTMLElement | null>(null);
const doneRef = ref<HTMLElement | null>(null);

const card = computed(() => props.cards[index.value] ?? null);
const contextParts = computed(() => {
  const current = card.value;
  if (!current) return [];
  return markMistakes(current.context, [{ id: current.id, fragment: current.fragment, correction: "", category: "", explanation: "", example: "" }]);
});

onMounted(() => {
  if (props.cards.length > 0) practiceStep("mistakes", "started");
});

async function reveal(): Promise<void> {
  revealed.value = true;
  await nextTick();
  knewRef.value?.focus();
}

async function answer(knew: boolean): Promise<void> {
  const current = card.value;
  if (!current || busy.value) return;
  busy.value = true;
  failed.value = false;
  try {
    const result = await talkApi.answerMistake(current.id, knew);
    emit("answered");
    if (result.resolved) {
      fixedNow.value = true;
      await new Promise((resolve) => setTimeout(resolve, 1200));
    }
    fixedNow.value = false;
    revealed.value = false;
    index.value++;
    if (!card.value) practiceStep("mistakes", "finished");
    await nextTick();
    // The next card replaces this one: focus follows, so a keyboard user never lands on nothing.
    (card.value ? promptRef.value : doneRef.value)?.focus();
  } catch {
    failed.value = true;
  } finally {
    busy.value = false;
  }
}
</script>
