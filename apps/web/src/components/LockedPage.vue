<template>
  <section class="space-y-4">
    <BackLink :href="game ? '/learn/games/' : '/learn/'" :label="t(game ? 'web.learn.hub.group.play' : 'web.nav.learn')" />
    <h1 class="page-title flex items-center gap-3"><span class="min-w-0 [overflow-wrap:anywhere]">{{ title }}</span><PaidBadge v-if="plans" /></h1>
    <div class="card space-y-4">
      <p class="text-base">{{ t(plans ? PLAN_ROWS[plans].about : "web.paid.closed") }}</p>
      <button v-if="plans" type="button" class="btn-primary" @click="showPlansFor(plans)">{{ t("web.limit.seePlans") }}</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { GroupedFeatureId } from "@polyglot/core/paid-features";
import { computed } from "vue";
import { t } from "../vue/i18n";
import { isGamesPage } from "../lib/learn-modes";
import { PLAN_ROWS } from "../lib/plan-rows";
import { needsPlan, showPlansFor } from "../vue/paid-features";
import BackLink from "./BackLink.vue";
import PaidBadge from "./PaidBadge.vue";

const props = defineProps<{ id: GroupedFeatureId; title: string }>();

const game = computed(() => isGamesPage(props.id));
/** null: kept to testers or admins, so there is no plan to offer. */
const plans = computed(() => needsPlan(props.id));
</script>
