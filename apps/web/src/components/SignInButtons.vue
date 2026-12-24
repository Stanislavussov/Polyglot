<template>
  <div class="flex flex-col gap-3">
    <a
      v-if="botId !== null && telegramHref"
      :href="telegramHref"
      :target="telegramHref.startsWith('tg:') ? undefined : '_blank'"
      rel="noopener"
      class="provider-btn"
      @click="emit('telegramOpened')"
    >
      <TelegramLogo class="absolute left-4 size-5" />
      {{ t("web.login.button") }}
    </a>
    <button
      v-else-if="botId !== null"
      type="button"
      class="provider-btn"
      :disabled="busy || telegram !== 'ready'"
      @click="openTelegram"
    >
      <TelegramLogo class="absolute left-4 size-5" />
      {{ t("web.login.button") }}
    </button>
    <button
      v-if="googleClientId"
      type="button"
      class="provider-btn"
      :disabled="busy || openGoogle === null"
      @click="openGoogleLogin"
    >
      <GoogleLogo class="absolute left-4 size-5" />
      {{ t("web.login.google") }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, shallowRef } from "vue";
import { lang, t } from "../lib/i18n";
import { loadGoogleLogin, loadTelegramWidget, openTelegramLogin } from "../lib/sign-in-widgets";
import GoogleLogo from "./GoogleLogo.vue";
import TelegramLogo from "./TelegramLogo.vue";

// A provider is shown only when its id is given: null hides it (not configured, or already connected).
const props = defineProps<{
  botId: number | null;
  googleClientId: string | null;
  busy?: boolean;
  /** The bot's sign-in link; without it the button opens Telegram's own window, which asks for a phone number. */
  telegramHref?: string | null;
}>();
const emit = defineEmits<{
  telegram: [user: TelegramLoginUser | null];
  telegramOpened: [];
  google: [accessToken: string];
  unavailable: [];
}>();

const telegram = ref<"loading" | "ready" | "failed">("loading");
const openGoogle = shallowRef<((onResult: (token: string | null) => void) => void) | null>(null);

function openTelegram(): void {
  if (props.botId === null) return;
  if (!openTelegramLogin(props.botId, lang.value, (user) => emit("telegram", user))) emit("unavailable");
}

// Closing Google's window is not an error: like big sites, the page just stays as it was.
function openGoogleLogin(): void {
  openGoogle.value?.((token) => {
    if (token) emit("google", token);
  });
}

// Each provider loads on its own: a blocked telegram.org must not keep the Google button away, and back.
onMounted(() => {
  if (props.botId !== null && !props.telegramHref) {
    loadTelegramWidget().then(
      () => (telegram.value = "ready"),
      () => {
        telegram.value = "failed";
        emit("unavailable");
      },
    );
  }
  if (props.googleClientId) {
    loadGoogleLogin(props.googleClientId).then(
      (open) => (openGoogle.value = open),
      () => emit("unavailable"),
    );
  }
});
</script>
