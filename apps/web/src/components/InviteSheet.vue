<template>
  <BottomSheet :open="open" @close="emit('close')">
    <template #title>{{ t("web.friends.invite") }}</template>
    <p class="text-base">{{ t("web.friends.inviteText") }}</p>
    <ShareLinks class="mt-4" :link="link" :message="t('web.friends.message')" :failed="failed" />
  </BottomSheet>
</template>

<script setup lang="ts">
import { watch } from "vue";
import { createOwnInvite } from "../client/friends";
import { t } from "../vue/i18n";
import { fieldsOf, useScreen } from "../vue/use-screen";
import BottomSheet from "./BottomSheet.vue";
import ShareLinks from "./ShareLinks.vue";

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: [] }>();

const screen = useScreen(createOwnInvite);
const { link, failed } = fieldsOf(screen);

watch(
  () => props.open,
  (open) => {
    if (open) void screen.make();
  },
);
</script>
