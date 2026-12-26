<template>
  <!-- Rewards side by side. One not earned yet is faded and says how many days it takes. -->
  <ul class="grid grid-cols-3 gap-x-2 gap-y-4 sm:grid-cols-6">
    <li v-for="{ id, days } in rewards" :key="id" class="flex min-w-0 flex-col items-center text-center">
      <RewardPicture :id="id" :class="['size-20', !earned.includes(id) && 'opacity-40 grayscale']" />
      <span class="mt-2 block w-full hyphens-auto break-words text-sm font-semibold">{{ rewardNames(t, [id]) }}</span>
      <span class="flex flex-wrap items-center justify-center gap-1 text-sm text-ink-muted">
        <Lock v-if="!earned.includes(id)" class="size-4 shrink-0" aria-hidden="true" />{{ t("web.rewards.days", { n: days }) }}
      </span>
    </li>
  </ul>
</template>

<script setup lang="ts">
import type { Reward, RewardId } from "@polyglot/core/rewards";
import { Lock } from "lucide-vue-next";
import { t } from "../vue/i18n";
import { rewardNames } from "../client/progress";
import RewardPicture from "./RewardPicture.vue";

defineProps<{ rewards: readonly Reward[]; earned: readonly RewardId[] }>();
</script>
