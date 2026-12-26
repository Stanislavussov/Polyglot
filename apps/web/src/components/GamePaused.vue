<template>
  <div class="absolute inset-0 grid place-content-center gap-4 rounded-2xl bg-surface-muted p-4 text-center">
    <p class="text-2xl font-semibold">{{ t("web.feed.paused") }}</p>
    <button type="button" data-resume class="btn-primary" @click="emit('resume')">{{ t("web.feed.resume") }}</button>
    <button v-if="!noLeave" type="button" class="btn-secondary" @click="emit('leave')">{{ t("web.feed.leave") }}</button>
  </div>
</template>

<script setup lang="ts">
import { t } from "../vue/i18n";

defineProps<{ noLeave?: boolean }>();
const emit = defineEmits<{ resume: []; leave: [] }>();
</script>
