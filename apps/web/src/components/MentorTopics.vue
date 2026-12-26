<template>
  <section class="space-y-2">
    <h2 class="text-sm font-semibold text-ink-muted">{{ t("web.learn.mentor.history") }}</h2>
    <ul class="space-y-1">
      <li v-for="thread in threads" :key="thread.id" class="flex items-center gap-1">
        <button type="button" class="min-h-11 min-w-0 flex-1 truncate rounded-lg px-3 py-2 text-left text-sm hover:bg-surface-muted" @click="emit('open', thread)">
          {{ thread.title }}
        </button>
        <button
          type="button"
          class="grid size-11 shrink-0 place-items-center rounded-full text-ink-muted hover:text-danger"
          :aria-label="t('web.learn.mentor.forgetTopic', { topic: thread.title })"
          :title="t('web.learn.mentor.forgetTopic', { topic: thread.title })"
          @click="emit('forget', thread)"
        >
          <Trash2 class="size-4" aria-hidden="true" />
        </button>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { Trash2 } from "lucide-vue-next";
import { t } from "../vue/i18n";
import type { MentorThread } from "../client/mentor-threads";

defineProps<{ threads: MentorThread[] }>();
const emit = defineEmits<{ open: [thread: MentorThread]; forget: [thread: MentorThread] }>();
</script>
