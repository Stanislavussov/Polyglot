<template>
  <button type="button" class="btn-secondary" :disabled="chat.busy.value || chat.current.value.turns.length === 0" @click="chat.startNew()">
    {{ t("web.learn.mentor.newTopic") }}
  </button>
</template>

<script setup lang="ts">
import { t } from "../lib/i18n";
import type { useMentorChat } from "../lib/use-mentor-chat";

defineProps<{ chat: ReturnType<typeof useMentorChat> }>();
</script>
