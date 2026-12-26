<template>
  <RunStage v-if="phase === 'running'" class="run-stage" :run="run" />
  <div v-else class="run-intro card space-y-4">
    <div class="flex items-center gap-4">
      <MonsterFigure class="figure h-20 shrink-0" :monster="ownMonster" face="smile" />
      <h2 data-heading tabindex="-1" class="min-w-0 text-xl font-bold outline-none">{{ t("web.run.intro") }}</h2>
    </div>
    <p class="text-base text-ink-muted">{{ t("web.run.controls") }}</p>
    <div class="page-action flex justify-end">
      <button type="button" class="btn-primary max-sm:w-full" @click="run.begin">{{ t("web.run.start") }}</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { t } from "../vue/i18n";
import { ownMonster } from "../vue/own-monster";
import type { FirstRun } from "../client/first-run";
import { fieldsOf } from "../vue/use-screen";
import MonsterFigure from "./MonsterFigure.vue";
import RunStage from "./RunStage.vue";

const { run } = defineProps<{ run: FirstRun }>();
const { phase } = fieldsOf(run);
</script>

<style scoped>
/* What the screen has left under the row of steps, as "Feed the monster" takes it. */
.run-stage {
  height: clamp(20rem, calc(100svh - 10rem), 42rem);
}
:global(.sheet .run-stage) {
  height: clamp(20rem, calc(100svh - var(--sheet-gap) - 13rem), 42rem);
}
/* A low screen: all that scrolls in the sheet, or beside its title and the row of steps the way itself would not be seen.
   The stage scrolls itself to the top (RunStage). */
@media (max-height: 600px) {
  :global(.sheet .run-stage) {
    height: max(14rem, calc(100svh - var(--sheet-gap) - 8rem));
    scroll-margin-top: 0;
  }
}
@media (max-height: 480px) and (orientation: landscape) {
  .run-stage {
    height: max(14rem, calc(100svh - 8.5rem));
  }
  :global(.sheet .run-intro) {
    padding-block: 0;
  }
  .figure {
    display: none;
  }
}
</style>
