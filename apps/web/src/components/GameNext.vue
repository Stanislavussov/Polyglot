<template>
  <div v-if="next" class="space-y-2">
    <p v-if="next.kind !== 'plan'" :id="reason" class="text-base text-ink-muted">{{ t(`web.games.next.${next.kind}`) }}</p>
    <a :href="next.href" :aria-describedby="next.kind === 'plan' ? undefined : reason" class="btn-secondary max-sm:w-full" @click="follow(missed)">
      <component :is="next.kind === 'plan' ? FlagTriangleRight : MODE_ICON[next.mode.page]" class="size-5 shrink-0" aria-hidden="true" />
      {{ next.kind === "plan" ? t("web.games.next.plan") : t(`web.learn.hub.${next.mode.page}.title`) }}
    </a>
  </div>
</template>

<script setup lang="ts">
import { FlagTriangleRight } from "lucide-vue-next";
import { useId } from "vue";
import { createGameOver } from "../client/game-over";
import type { GameWordRef } from "../client/game-words";
import type { GamePage } from "../lib/learn-modes";
import { pathStageIn } from "../lib/path-stage";
import { client } from "../vue/client";
import { t } from "../vue/i18n";
import { MODE_ICON } from "../vue/learn-icons";
import { me } from "../vue/me";
import { useLearnFeatures } from "../vue/use-learn-features";
import { useScreen } from "../vue/use-screen";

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
const { follow, next } = useScreen(createGameOver, {
  game: props.game,
  language: props.language,
  // As the shell reads it: the plan is not offered to who studies without it, whatever stands in the address.
  fromPlan: (!me.value || client.studyWay.followsPath()) && pathStageIn(window.location.search) !== null,
  missed: props.missed.length > 0,
  features: features.value,
});
</script>
