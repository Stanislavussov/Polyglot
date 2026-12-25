<template>
  <!-- What a newcomer may still do, in any order. Nothing here is required, so it can be put away for good. -->
  <section class="card" aria-labelledby="first-steps-title">
    <div class="flex items-center justify-between gap-3">
      <h2 id="first-steps-title" class="min-w-0 text-xl font-bold">{{ t("web.firstSteps.title") }}</h2>
      <button type="button" class="state-layer -my-2 -mr-2 grid size-11 shrink-0 place-items-center rounded-full text-ink-muted" :aria-label="t('web.push.noticeClose')" @click="emit('hide')">
        <X class="size-5" aria-hidden="true" />
      </button>
    </div>
    <ul :class="['mt-2 grid gap-1 md:gap-x-6', steps.length % 2 ? 'md:grid-cols-3' : 'md:grid-cols-2']">
      <li v-for="step in steps" :key="step.id">
        <p v-if="step.done" class="flex min-h-11 items-center gap-3 text-base text-ink-muted">
          <CircleCheck class="size-6 shrink-0 text-primary" aria-hidden="true" />
          <span class="min-w-0"><span class="line-through">{{ t(LABEL[step.id]) }}</span><span class="sr-only"> – {{ t("web.firstSteps.done") }}</span></span>
        </p>
        <button v-else type="button" class="state-layer -mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center gap-3 rounded-2xl px-2 text-left text-base font-semibold" @click="emit('start', step.id)">
          <Circle class="size-6 shrink-0 text-control-line" aria-hidden="true" />
          <span class="min-w-0 flex-1">{{ t(LABEL[step.id]) }}</span>
          <ChevronRight class="size-5 shrink-0 text-ink-muted" aria-hidden="true" />
        </button>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { ChevronRight, Circle, CircleCheck, X } from "lucide-vue-next";
import type { FirstStep, FirstStepId } from "../lib/first-steps";
import { t } from "../lib/i18n";

const LABEL: Record<FirstStepId, string> = {
  setup: "web.firstSteps.setup",
  translate: "web.firstSteps.translate",
  pick: "web.firstSteps.pick",
  level: "web.path.level.title",
  monster: "web.firstSteps.monster",
};

defineProps<{ steps: FirstStep[] }>();
const emit = defineEmits<{ start: [id: FirstStepId]; hide: [] }>();
</script>
