<template>
  <!-- What a newcomer may still do, in any order. One quiet button: the list opens only when asked for (owner, 2026-12-25). -->
  <div>
    <button
      id="first-steps"
      type="button"
      aria-haspopup="dialog"
      class="state-layer flex min-h-11 max-w-full items-center gap-3 rounded-3xl bg-surface px-4 py-2 text-left text-sm font-semibold text-primary"
      @click="open = true"
    >
      <ListChecks class="size-5 shrink-0" aria-hidden="true" />
      <span class="min-w-0">{{ t("web.firstSteps.title") }}</span>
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
import { ref } from "vue";
import type { FirstStep, FirstStepId } from "../lib/first-steps";
import { t } from "../lib/i18n";
import BottomSheet from "./BottomSheet.vue";

const LABEL: Record<FirstStepId, string> = {
  setup: "web.firstSteps.setup",
  translate: "web.firstSteps.translate",
  pick: "web.firstSteps.pick",
  level: "web.path.level.title",
  monster: "web.firstSteps.monster",
};

defineProps<{ steps: FirstStep[] }>();
const emit = defineEmits<{ start: [id: FirstStepId]; hide: [] }>();

const open = ref(false);
let chosen: FirstStepId | "hide" | null = null;

function leave(choice: FirstStepId | "hide"): void {
  chosen = choice;
  open.value = false;
}

// Acted on once the sheet is gone: while it is open it holds the focus, and the text box could not take it.
function afterClose(event: Event): void {
  const choice = chosen;
  chosen = null;
  if (!choice) return;
  event.preventDefault();
  if (choice === "hide") emit("hide");
  else emit("start", choice);
}
</script>
