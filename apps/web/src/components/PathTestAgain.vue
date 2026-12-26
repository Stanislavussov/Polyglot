<template>
  <p v-if="opensAt" class="text-base text-ink-muted">{{ t("web.path.level.wait", { date: longDate(opensAt) }) }}</p>
  <button v-else type="button" class="btn-secondary" @click="emit('test')">{{ t("web.path.level.again") }}</button>
</template>

<script setup lang="ts">
import { t } from "../lib/i18n";
import { longDate } from "../lib/long-date";

defineProps<{ opensAt: string | null }>();
const emit = defineEmits<{ test: [] }>();
</script>
