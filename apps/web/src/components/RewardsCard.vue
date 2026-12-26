<template>
  <!-- For days of study first, since everyone can earn them; what is earned with friends waits under a fold. -->
  <section class="card" aria-labelledby="rewards-title">
    <h2 id="rewards-title" class="text-xl font-bold">{{ t("web.rewards.study") }}</h2>
    <p class="mt-2 text-base text-ink-muted">{{ t("web.rewards.studyIntro") }}</p>
    <div v-if="failed" class="mt-4">
      <p role="alert" class="text-sm text-danger">{{ t("web.common.error") }}</p>
      <button type="button" class="btn-secondary mt-3" @click="load">{{ t("web.common.retry") }}</button>
    </div>
    <MonsterLoader v-else-if="!rewards" :label="t('web.common.loading')" />
    <template v-else>
      <RewardShelf class="mt-4" :rewards="STUDY_REWARDS" :earned="rewards.earned" />
      <CardFold class="mt-4" plain :label="t('web.rewards.friends')">
      <p class="text-base text-ink-muted">{{ t("web.rewards.intro") }}</p>
      <div class="mt-4 rounded-2xl bg-surface-muted p-4">
        <DaysBar
          v-if="next"
          :label="t('web.rewards.next', { name: rewardNames([next.id]), n: Math.min(rewards.days, next.days), total: next.days })"
          :days="rewards.days"
          :total="next.days"
        />
        <p v-else class="text-base font-semibold">{{ t("web.rewards.all") }} {{ t("web.rewards.streak", { n: rewards.days }) }}</p>
        <p v-if="rewards.addedToday" class="mt-2 flex items-center gap-2 text-sm">
          <Check class="size-5 shrink-0" aria-hidden="true" />{{ t("web.rewards.today") }}
        </p>
        <a href="/friends/" class="btn-secondary mt-3"><Users class="size-5" aria-hidden="true" />{{ t("web.friends.title") }}</a>
      </div>
      <RewardShelf class="mt-6" :rewards="LEARNER_REWARDS" :earned="rewards.earned" />
      <h3 class="mt-8 text-xl font-bold">{{ t("web.rewards.team") }}</h3>
      <p class="mt-2 text-base text-ink-muted">{{ t("web.rewards.teamIntro") }}</p>
      <RewardShelf class="mt-4" :rewards="TEAM_REWARDS" :earned="rewards.earned" />
      </CardFold>
    </template>
  </section>
</template>

<script setup lang="ts">
import { LEARNER_REWARDS, STUDY_REWARDS, TEAM_REWARDS } from "@polyglot/core/rewards";
import { Check, Users } from "lucide-vue-next";
import { computed, onMounted, ref } from "vue";
import { api } from "../platform/api";
import { t } from "../vue/i18n";
import { markRewardsSeen, nextReward, rewardNames } from "../lib/rewards";
import type { Rewards } from "../lib/types";
import CardFold from "./CardFold.vue";
import DaysBar from "./DaysBar.vue";
import MonsterLoader from "./MonsterLoader.vue";
import RewardShelf from "./RewardShelf.vue";

const rewards = ref<Rewards | null>(null);
const failed = ref(false);
const next = computed(() => nextReward(LEARNER_REWARDS, rewards.value?.earned ?? []));

async function load(): Promise<void> {
  failed.value = false;
  try {
    rewards.value = await api.rewards();
    markRewardsSeen();
  } catch {
    failed.value = true;
  }
}

onMounted(load);
</script>
