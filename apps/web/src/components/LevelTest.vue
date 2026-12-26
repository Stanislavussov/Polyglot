<template>
  <article class="card space-y-6" aria-live="polite">
    <TaskProgress :in-sheet="inSheet" :value="levelProgress(state)" :label="t('web.path.level.progress')" @close="emit('close')">
      <button v-if="canGoBack(state)" type="button" class="btn-icon" :title="t('web.welcome.back')" :aria-label="t('web.welcome.back')" @click="test.back()">
        <ChevronLeft class="size-4" aria-hidden="true" />
      </button>
      <LangBadge v-else :code="lang" />
    </TaskProgress>

    <template v-if="question">
      <div class="min-h-24 space-y-2">
        <p :id="promptId" class="text-sm text-ink-muted">{{ t("web.path.level.question") }}</p>
        <h2 ref="heading" tabindex="-1" class="text-2xl font-semibold outline-none [overflow-wrap:anywhere]" :lang="lang">
          {{ before }}<span class="inline-block w-16 border-b-2 border-current" aria-hidden="true">&nbsp;</span><span class="sr-only"> ({{ t("web.path.level.gap") }}) </span>{{ after }}
        </h2>
      </div>
      <div class="grid gap-3" role="group" :aria-labelledby="promptId">
        <button v-for="(option, index) in question.options" :key="`${question.id}-${index}`" type="button" class="choice w-full !text-xl" :lang="lang" @click="test.choose(index)">
          <span class="min-w-0 [overflow-wrap:anywhere]">{{ option }}</span>
        </button>
        <button type="button" class="filter-reset min-h-11 justify-self-start" @click="test.choose(SKIP)">{{ t("web.path.level.dontKnow") }}</button>
      </div>
    </template>
    <div v-else-if="state.failed" class="space-y-4">
      <p role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
      <button type="button" class="btn-primary" @click="test.load()">{{ t("web.common.retry") }}</button>
    </div>
    <MonsterLoader v-else :label="t('web.common.loading')" />
  </article>
</template>

<script setup lang="ts">
import { ChevronLeft } from "lucide-vue-next";
import { computed, nextTick, onMounted, ref, useId, watch } from "vue";
import { canGoBack, levelProgress, levelQuestion, SKIP } from "../client/level-test";
import { client } from "../vue/client";
import { t } from "../vue/i18n";
import { useStore } from "../vue/use-store";
import LangBadge from "./LangBadge.vue";
import MonsterLoader from "./MonsterLoader.vue";
import TaskProgress from "./TaskProgress.vue";

const props = defineProps<{ lang: string; inSheet?: boolean }>();
/** `done`: the result is stored; the page reads it anew. */
const emit = defineEmits<{ done: []; close: [] }>();

const promptId = useId();
const heading = ref<HTMLElement | null>(null);
const test = client.levelTests.of(props.lang);
const state = useStore(test);
const question = computed(() => levelQuestion(state.value));
const before = computed(() => question.value?.sentence.split("___")[0] ?? "");
const after = computed(() => question.value?.sentence.split("___")[1] ?? "");

watch(question, show);

async function show(next: typeof question.value): Promise<void> {
  if (!next) return;
  test.shown();
  await nextTick();
  heading.value?.focus({ preventScroll: true });
}
watch(() => state.value.outcome, (outcome) => {
  if (outcome) emit("done");
});
onMounted(() => void (question.value ? show(question.value) : test.load()));
</script>
