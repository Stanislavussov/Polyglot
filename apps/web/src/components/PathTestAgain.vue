<template>
  <p v-if="opensAt" class="text-base text-ink-muted">{{ t("web.path.level.wait", { date: longDate(opensAt, lang) }) }}</p>
  <button v-else type="button" class="btn-secondary" @click="emit('test')">{{ t(tested ? "web.path.level.again" : "web.path.level.title") }}</button>
</template>

<script setup lang="ts">
import { lang, t } from "../vue/i18n";
import { longDate } from "../lib/format";

/** `tested`: the test was taken before; a level may also be only named. */
defineProps<{ tested: boolean; opensAt: string | null }>();
const emit = defineEmits<{ test: [] }>();
</script>
