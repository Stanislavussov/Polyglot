<template>
  <div role="alert" class="rounded-2xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">
    {{ message }}
    <!-- Only the plan's own limit grows with a bigger plan; the daily ceiling is the same for everyone. -->
    <a v-if="reason !== 'daily_ceiling'" href="/plan/" class="ml-1 inline-flex min-h-11 items-center font-semibold underline">{{ t("web.limit.seePlans") }}</a>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { formatReset } from "../lib/format";
import { lang, t } from "../vue/i18n";

const props = defineProps<{
  reason?: "plan" | "daily_ceiling";
  resetAt?: string;
}>();

const message = computed(() =>
  t(props.reason === "daily_ceiling" ? "web.limit.daily" : "web.limit.plan", {
    time: formatReset(props.resetAt, lang.value),
  }),
);
</script>
