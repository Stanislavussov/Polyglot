<template>
  <p v-if="lockedHint" role="alert" class="rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">
    {{ t("web.explore.lockedHint") }}
    <a href="/plan/" class="ml-1 inline-flex min-h-11 items-center font-semibold underline">{{ t("web.limit.seePlans") }}</a>
  </p>
  <LimitNotice v-else-if="limit" :limit="limit" />
  <p v-else-if="errorText" role="alert" class="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ errorText }}</p>
</template>

<script setup lang="ts">
import { t } from "../lib/i18n";
import type { LimitInfo } from "../lib/limit";
import LimitNotice from "./LimitNotice.vue";

defineProps<{
  lockedHint: boolean;
  limit: LimitInfo | null;
  errorText: string | null;
}>();
</script>
