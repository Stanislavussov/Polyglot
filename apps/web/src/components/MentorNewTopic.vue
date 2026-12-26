<template>
  <!-- Invisible, not gone, while there is no topic to leave: the row keeps its height. -->
  <button type="button" :class="['btn-secondary', chat.get().current.turns.length === 0 && 'invisible']" :disabled="chat.get().busy" @click="chat.startNew()">
    {{ t("web.learn.mentor.newTopic") }}
  </button>
</template>

<script setup lang="ts">
import type { MentorChat } from "../client/mentor-chat";
import { t } from "../vue/i18n";

defineProps<{ chat: MentorChat }>();
</script>
