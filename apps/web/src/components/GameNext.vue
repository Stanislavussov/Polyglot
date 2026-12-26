<template>
  <div v-if="next" class="space-y-2">
    <p v-if="next.kind !== 'plan'" :id="reason" class="text-base text-ink-muted">{{ t(`web.games.next.${next.kind}`) }}</p>
    <a :href="next.href" :aria-describedby="next.kind === 'plan' ? undefined : reason" class="btn-secondary max-sm:w-full" @click="take">
      <component :is="next.kind === 'plan' ? FlagTriangleRight : next.mode.icon" class="size-5 shrink-0" aria-hidden="true" />
      {{ next.kind === "plan" ? t("web.games.next.plan") : t(`web.learn.hub.${next.mode.page}.title`) }}
    </a>
  </div>
</template>

<script setup lang="ts">
import { FlagTriangleRight } from "lucide-vue-next";
import { useId } from "vue";
import { gameNext, noteFinished } from "../lib/game-next";
import { t } from "../lib/i18n";
import type { GamePage } from "../lib/learn-modes";
import { me } from "../lib/me-store";
import { handOver } from "../lib/missed-words";
import { followsPath } from "../lib/path-choice";
import { pathStageIn, planLangIn } from "../lib/path-stage";
import type { GameWordRef } from "../lib/use-game-words";
import { useLearnFeatures } from "../lib/use-learn-features";

const props = withDefaults(
  defineProps<{
    game: GamePage;
    /** What was played: a studied language, or `ALL_LANGUAGES`. */
    language: string;
    /** Only those the other word game can deal. */
    missed?: readonly GameWordRef[];
  }>(),
  { missed: () => [] },
);

const reason = useId();
const features = useLearnFeatures();
// Decided once: saving or removing a word on the same screen must not change the step under the finger.
const next = gameNext({
  game: props.game,
  language: props.language,
  // As the shell reads it: the plan is not offered to who studies without it, whatever stands in the address.
  fromPlan: (!me.value || followsPath.value) && pathStageIn(window.location.search) !== null,
  planLang: planLangIn(window.location.search),
  missed: props.missed.length > 0,
  features: features.value,
  finished: noteFinished(props.game),
});

/** Only now: a word saved a moment ago goes by its entry, a removed one stays behind. */
function take(): void {
  if (next?.kind === "words") handOver(next.to, props.language, props.missed);
}
</script>
