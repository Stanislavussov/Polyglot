<template>
  <LimitNotice v-if="limit" :reason="limit.reason" :reset-at="limit.resetAt" />
  <p v-else-if="errorText" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ errorText }}</p>
</template>

<script setup lang="ts">
import LimitNotice from "./LimitNotice.vue";

defineProps<{
  limit: { reason?: "plan" | "daily_ceiling"; resetAt?: string } | null;
  errorText: string | null;
}>();
</script>
