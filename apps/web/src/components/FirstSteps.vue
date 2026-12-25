<template>
  <!-- What a newcomer may still do, in any order. A banner with how many are left; the list opens only when asked for (owner, 2026-12-25). -->
  <div>
    <button
      id="first-steps"
      type="button"
      aria-haspopup="dialog"
      class="state-layer flex min-h-14 w-full items-center gap-3 rounded-2xl bg-primary-soft px-4 py-3 text-left text-base font-semibold text-primary-soft-fg"
      @click="open = true"
    >
      <ListChecks class="size-6 shrink-0" aria-hidden="true" />
      <span class="min-w-0 flex-1">{{ t("web.firstSteps.title") }}<span class="sr-only"> – {{ t("web.firstSteps.left", { count: left }) }}</span></span>
      <span class="grid h-7 min-w-7 shrink-0 place-items-center rounded-full bg-primary px-2 text-sm font-bold tabular-nums text-primary-fg" aria-hidden="true">{{ left }}</span>
      <ChevronRight class="size-5 shrink-0" aria-hidden="true" />
    </button>

    <BottomSheet :open="open" @close="open = false" @close-auto-focus="afterClose">
      <template #title>{{ t("web.firstSteps.title") }}</template>
      <ul class="grid gap-1">
        <li v-for="step in steps" :key="step.id">
          <p v-if="step.done" class="flex min-h-12 items-center gap-3 text-base text-ink-muted">
            <CircleCheck class="size-6 shrink-0 text-primary" aria-hidden="true" />
            <span class="min-w-0"><span class="line-through">{{ t(LABEL[step.id]) }}</span><span class="sr-only"> – {{ t("web.firstSteps.done") }}</span></span>
          </p>
          <button v-else type="button" class="state-layer -mx-2 flex min-h-12 w-[calc(100%+1rem)] items-center gap-3 rounded-2xl px-2 text-left text-base font-semibold" @click="leave(step.id)">
            <Circle class="size-6 shrink-0 text-control-line" aria-hidden="true" />
            <span class="min-w-0 flex-1">{{ t(LABEL[step.id]) }}</span>
            <ChevronRight class="size-5 shrink-0 text-ink-muted" aria-hidden="true" />
          </button>
        </li>
      </ul>
      <template #footer>
        <button type="button" class="btn-secondary w-full sm:w-auto" @click="leave('hide')">{{ t("web.install.never") }}</button>
      </template>
    </BottomSheet>
  </div>
</template>

<script setup lang="ts">
import { ChevronRight, Circle, CircleCheck, ListChecks } from "lucide-vue-next";
import { computed, ref } from "vue";
import type { FirstStep, FirstStepId } from "../lib/first-steps";
import { t } from "../lib/i18n";
import BottomSheet from "./BottomSheet.vue";

const LABEL: Record<FirstStepId, string> = {
  setup: "web.firstSteps.setup",
  level: "web.path.level.title",
  plan: "web.firstSteps.plan",
  reminders: "web.firstSteps.reminders",
  pick: "web.firstSteps.pick",
  monster: "web.firstSteps.monster",
};

const props = defineProps<{ steps: FirstStep[] }>();
const emit = defineEmits<{ start: [id: FirstStepId]; hide: [] }>();

const left = computed(() => props.steps.filter(({ done }) => !done).length);
const open = ref(false);
let chosen: FirstStepId | "hide" | null = null;

function leave(choice: FirstStepId | "hide"): void {
  chosen = choice;
  open.value = false;
}

// Acted on once the sheet is gone: while it is open it holds the focus, and the next one could not take it.
function afterClose(event: Event): void {
  const choice = chosen;
  chosen = null;
  if (!choice) return;
  event.preventDefault();
  if (choice === "hide") emit("hide");
  else emit("start", choice);
}
</script>
