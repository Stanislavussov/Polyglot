<template>
  <!-- Invisible, not gone, while there is no topic to leave: the row keeps its height. -->
  <button type="button" :class="['btn-secondary', chat.current.value.turns.length === 0 && 'invisible']" :disabled="chat.busy.value" @click="chat.startNew()">
    {{ t("web.learn.mentor.newTopic") }}
  </button>
</template>

<script setup lang="ts">
import { t } from "../vue/i18n";
import type { useMentorChat } from "../lib/use-mentor-chat";

defineProps<{ chat: ReturnType<typeof useMentorChat> }>();
</script>
