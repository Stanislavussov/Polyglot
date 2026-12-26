<template>
  <!-- How long a short route is, and what each length holds: the steps of the Ascent itself, a step a day. -->
  <ClimbCard :route="{ days, day: 1, over: false }" aria-labelledby="path-short">
    <h2 id="path-short" tabindex="-1" class="text-2xl font-semibold outline-none">{{ t("web.short.howLong") }}</h2>
    <p id="path-short-rule" class="mt-2 text-base text-ink-muted">{{ t("web.short.rule") }}</p>
    <div class="mt-4 grid gap-3" role="radiogroup" aria-labelledby="path-short" aria-describedby="path-short-rule">
      <label v-for="option in options" :key="option.days" class="choice !items-start !p-4">
        <input v-model="days" type="radio" name="short-days" class="mt-0.5 size-5 shrink-0" :value="option.days" />
        <span class="min-w-0">
          <span class="block text-base font-semibold">{{ t("web.short.days", { n: option.days }) }}</span>
          <span class="mt-1 block text-base">{{ t(`web.short.for${option.days}`) }}</span>
          <span v-if="option.ahead" class="mt-1 block text-sm">{{ option.ahead }}</span>
        </span>
      </label>
    </div>
    <p v-if="first" class="mt-4 text-base">{{ t("web.short.first", { title: first.title }) }}</p>
    <div class="page-action mt-6 flex">
      <button type="button" class="btn-primary" @click="emit('choose', days)">{{ t("web.path.result.next") }}</button>
    </div>
  </ClimbCard>
</template>

<script setup lang="ts">
import { aheadIn, SHORT_PLAN_DAYS, type ShortPlanDays } from "@polyglot/core/short-plan";
import { computed, ref } from "vue";
import { t } from "../lib/i18n";
import { skillOfDay } from "../lib/path-stage";
import type { PathPlan } from "../lib/types";
import ClimbCard from "./ClimbCard.vue";

const props = defineProps<{ plan: PathPlan }>();
const emit = defineEmits<{ choose: [days: ShortPlanDays] }>();

const days = ref<ShortPlanDays>(props.plan.short?.days ?? SHORT_PLAN_DAYS[0]);

/** A longer one that holds no more than the one before it does not say the same again. */
const options = computed(() => {
  const told = SHORT_PLAN_DAYS.map((length) => {
    const { titles, all } = aheadIn(length, props.plan.stages);
    if (titles.length === 0) return "";
    return all ? t("web.short.all", { level: props.plan.level }) : titles.join(" · ");
  });
  return SHORT_PLAN_DAYS.map((length, i) => ({ days: length, ahead: told[i] === told[i - 1] ? "" : told[i] }));
});
/** Something to say on the very first day; half-way through a route it is no longer the first. */
const first = computed(() => (props.plan.short?.over === false ? null : skillOfDay(props.plan)));
</script>
