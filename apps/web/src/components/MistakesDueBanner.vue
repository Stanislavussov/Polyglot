<template>
  <!-- Mistakes join the daily review (Task 90): one quiet line, so the word card's button stays the main one. -->
  <Transition name="collapse">
    <div v-if="due > 0" class="collapse-box">
      <div>
        <div class="mt-4 flex items-center gap-3 rounded-2xl bg-surface py-2 pl-4 pr-2 text-sm">
          <span class="min-w-0 flex-1">{{ t("web.mistakes.due", { count: due }) }}</span>
          <a class="btn-secondary shrink-0" href="/learn/mistakes/?practice=1">{{ t("web.mistakes.practice") }}</a>
        </div>
      </div>
    </div>
  </Transition>
</template>

<script setup lang="ts">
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
