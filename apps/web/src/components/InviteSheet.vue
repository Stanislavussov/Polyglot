<template>
  <BottomSheet :open="open" @close="emit('close')">
    <template #title>{{ t("web.friends.invite") }}</template>
    <p class="text-base">{{ t("web.friends.inviteText") }}</p>
    <!-- The rows keep their place while the link is on its way, so the sheet does not grow under the thumb. -->
    <div class="mt-4 min-h-44">
      <p v-if="failed" role="alert" class="text-sm text-danger">{{ t("web.common.error") }}</p>
      <div v-else-if="link" class="flex flex-col gap-2">
        <a :href="telegramShareLink(link, message)" target="_blank" rel="noopener" class="btn-secondary">
          <TelegramLogo class="size-5" />Telegram
        </a>
        <a :href="emailShareLink(link, message)" class="btn-secondary">
          <Mail class="size-5" aria-hidden="true" />{{ t("web.friends.email") }}
        </a>
        <button type="button" class="btn-secondary" @click="copy">
          <Link2 class="size-5" aria-hidden="true" />{{ t("web.friends.copyLink") }}
        </button>
      </div>
    </div>
  </BottomSheet>
</template>

<script setup lang="ts">
import { Link2, Mail } from "lucide-vue-next";
import { computed, ref, watch } from "vue";
import { api } from "../lib/api";
import { t } from "../lib/i18n";
import { emailShareLink, inviteLink, telegramShareLink } from "../lib/invite-link";
import { toast } from "../lib/toast";
import BottomSheet from "./BottomSheet.vue";
import TelegramLogo from "./TelegramLogo.vue";

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: [] }>();

const link = ref<string | null>(null);
const failed = ref(false);
const message = computed(() => t("web.friends.message"));

// Asked each time: removing a friend closes the old link, and taking it again makes it live longer.
watch(
  () => props.open,
  async (open) => {
    if (!open) return;
    link.value = null;
    failed.value = false;
    try {
      link.value = inviteLink(window.location.origin, (await api.friendInvite()).token);
    } catch {
      failed.value = true;
    }
  },
);

async function copy(): Promise<void> {
  if (!link.value) return;
  try {
    await navigator.clipboard.writeText(link.value);
    toast(t("web.friends.copied"));
  } catch {
    toast(t("web.translate.copyFailed"));
  }
}
</script>
