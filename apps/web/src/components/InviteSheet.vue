<template>
  <BottomSheet :open="open" @close="emit('close')">
    <template #title>{{ t("web.friends.invite") }}</template>
    <p class="text-base">{{ t("web.friends.inviteText") }}</p>
    <ShareLinks class="mt-4" :link="link" :message="t('web.friends.message')" :failed="failed" />
  </BottomSheet>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import { api } from "../platform/api";
import { t } from "../vue/i18n";
import { inviteLink } from "../lib/invite-link";
import BottomSheet from "./BottomSheet.vue";
import ShareLinks from "./ShareLinks.vue";

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: [] }>();

const link = ref<string | null>(null);
const failed = ref<string | null>(null);

// Asked each time: removing a friend closes the old link, and taking it again makes it live longer.
watch(
  () => props.open,
  async (open) => {
    if (!open) return;
    link.value = null;
    failed.value = null;
    try {
      link.value = inviteLink(window.location.origin, (await api.friendInvite()).token);
    } catch {
      failed.value = "web.common.error";
    }
  },
);
</script>
