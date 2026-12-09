<template>
  <!-- Mistakes join the daily review (Task 90): one line, so the word cards stay the focus. -->
  <div v-if="due > 0" class="flex flex-wrap items-center gap-3 rounded-2xl bg-primary-soft px-4 py-3 text-sm text-primary-soft-fg">
    <ListChecks class="size-5 shrink-0" aria-hidden="true" />
    <span class="min-w-0 flex-1">{{ t("web.mistakes.due", { count: due }) }}</span>
    <a class="btn-primary" href="/learn/mistakes/?practice=1">{{ t("web.mistakes.practice") }}</a>
  </div>
</template>

<script setup lang="ts">
import { ListChecks } from "lucide-vue-next";
import { onMounted, ref } from "vue";
import { t } from "../lib/i18n";
import { loadMe } from "../lib/me-store";
import { talkApi } from "../lib/talk-api";

const due = ref(0);

onMounted(async () => {
  if (!(await loadMe())?.features.talk) return;
  due.value = (await talkApi.dueMistakes().catch(() => null))?.dueCount ?? 0;
});
</script>
