<template>
  <p v-if="notice.lockedHint" role="alert" class="rounded-2xl bg-warning-soft px-4 py-3 text-sm text-warning-fg">{{ t("web.explore.lockedHint") }}</p>
  <LimitNotice v-else-if="notice.limit" :reason="notice.limit.reason" :reset-at="notice.limit.resetAt" />
  <p v-else-if="notice.errorKey" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t(notice.errorKey, notice.errorParams) }}</p>
</template>

<script setup lang="ts">
import { t } from "../lib/i18n";
import type { ExploreNotice } from "../lib/use-word-explore";
import LimitNotice from "./LimitNotice.vue";

defineProps<{ notice: ExploreNotice }>();
</script>
