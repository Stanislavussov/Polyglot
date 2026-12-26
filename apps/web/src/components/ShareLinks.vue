<template>
  <!-- Every way to hand a link to a person. The rows keep their place while the link is on its way, so the sheet does not grow under the thumb. -->
  <div :class="canShare ? 'min-h-52' : 'min-h-40'">
    <p v-if="failed" role="alert" class="text-sm text-danger">{{ t(failed) }}</p>
    <div v-else-if="link" class="flex flex-col gap-2">
      <button v-if="canShare" type="button" class="btn-primary" @click="share(link)">
        <Share2 class="size-5" aria-hidden="true" />{{ t("web.friends.shareLink") }}
      </button>
      <a :href="telegramShareLink(link, message)" target="_blank" rel="noopener" class="btn-secondary">
        <TelegramLogo class="size-5" />Telegram
      </a>
      <a :href="emailShareLink(link, message)" class="btn-secondary">
        <Mail class="size-5" aria-hidden="true" />{{ t("web.friends.email") }}
      </a>
      <button type="button" class="btn-secondary" @click="copy(link)">
        <Link2 class="size-5" aria-hidden="true" />{{ t("web.friends.copyLink") }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Link2, Mail, Share2 } from "lucide-vue-next";
import { t } from "../vue/i18n";
import { emailShareLink, telegramShareLink } from "../lib/invite-link";
import { toast } from "../vue/toast";
import TelegramLogo from "./TelegramLogo.vue";

/** `failed`: the message's key when there will be no link. */
const props = defineProps<{ link: string | null; message: string; failed: string | null }>();

// The device's own sheet reaches every messenger at once; Firefox on computers has none.
const canShare = typeof navigator.share === "function";

async function share(url: string): Promise<void> {
  try {
    await navigator.share({ text: props.message, url });
  } catch (error) {
    // Closing the sheet without choosing anyone is not a failure.
    if (!(error instanceof DOMException && error.name === "AbortError")) toast(t("web.common.error"));
  }
}

async function copy(url: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(url);
    toast(t("web.friends.copied"));
  } catch {
    toast(t("web.translate.copyFailed"));
  }
}
</script>
