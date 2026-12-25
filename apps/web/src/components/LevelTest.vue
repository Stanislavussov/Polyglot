<template>
  <article class="card space-y-6" aria-live="polite">
    <div class="flex items-center gap-3">
      <button v-if="test.canGoBack.value" type="button" class="btn-icon" :title="t('web.welcome.back')" :aria-label="t('web.welcome.back')" @click="test.back()">
        <ChevronLeft class="size-4" aria-hidden="true" />
      </button>
      <LangBadge v-else :code="lang" />
      <div
        class="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-line"
        role="progressbar"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-valuenow="Math.round(test.progress.value * 100)"
        :aria-label="t('web.path.level.progress')"
      >
        <div class="h-full rounded-full bg-primary transition-[width]" :style="{ width: `${test.progress.value * 100}%` }" />
      </div>
      <button type="button" class="btn-icon" :title="t('web.push.noticeClose')" :aria-label="t('web.push.noticeClose')" @click="emit('close')">
        <X class="size-4" aria-hidden="true" />
      </button>
    </div>

    <template v-if="question">
      <div class="min-h-24 space-y-2">
        <p :id="promptId" class="text-sm text-ink-muted">{{ t("web.path.level.question") }}</p>
        <h2 ref="heading" tabindex="-1" class="text-2xl font-semibold outline-none [overflow-wrap:anywhere]" :lang="lang">
          {{ before }}<span class="inline-block w-16 border-b-2 border-current" aria-hidden="true">&nbsp;</span><span class="sr-only"> ({{ t("web.path.level.gap") }}) </span>{{ after }}
        </h2>
      </div>
      <div class="grid gap-3" role="group" :aria-labelledby="promptId">
        <button v-for="(option, index) in question.options" :key="`${question.id}-${index}`" type="button" class="choice w-full !text-xl" :lang="lang" @click="choose(index)">
          <span class="min-w-0 [overflow-wrap:anywhere]">{{ option }}</span>
        </button>
        <button type="button" class="filter-reset min-h-11 justify-self-start" @click="choose(SKIP)">{{ t("web.path.level.dontKnow") }}</button>
      </div>
    </template>
    <div v-else-if="test.failed.value" class="space-y-4">
      <p role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t("web.common.error") }}</p>
      <button type="button" class="btn-primary" @click="test.load()">{{ t("web.common.retry") }}</button>
    </div>
    <MonsterLoader v-else :label="t('web.common.loading')" />
  </article>
</template>

<script setup lang="ts">
import { ChevronLeft, X } from "lucide-vue-next";
import { computed, nextTick, onMounted, ref, useId, watch } from "vue";
import { api } from "../lib/api";
import { t } from "../lib/i18n";
import { SKIP, useLevelTest } from "../lib/use-level-test";
import LangBadge from "./LangBadge.vue";
import MonsterLoader from "./MonsterLoader.vue";

const props = defineProps<{ lang: string }>();
/** `done`: the result is stored; the page reads it anew. */
const emit = defineEmits<{ done: []; close: [] }>();

const promptId = useId();
const heading = ref<HTMLElement | null>(null);
const test = useLevelTest((answers) => api.levelStep(props.lang, answers));
const question = test.question;
const before = computed(() => question.value?.sentence.split("___")[0] ?? "");
const after = computed(() => question.value?.sentence.split("___")[1] ?? "");

/** The next question's options stand where this one's were: a double tap must not answer both. */
const DOUBLE_TAP_MS = 350;
let shownAt = 0;

function choose(answer: number | typeof SKIP): void {
  if (performance.now() - shownAt < DOUBLE_TAP_MS) return;
  void test.choose(answer);
}

watch(question, async (next) => {
  if (!next) return;
  shownAt = performance.now();
  await nextTick();
  heading.value?.focus({ preventScroll: true });
});
watch(test.outcome, (outcome) => {
  if (outcome) emit("done");
});
onMounted(() => void test.load());
</script>
