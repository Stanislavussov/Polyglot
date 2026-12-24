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
      :disabled="busy"
      @click="openGoogle"
    >
      <GoogleLogo class="absolute left-4 size-5" />
      {{ t("web.login.google") }}
    </button>
    <button v-if="passkey" type="button" class="provider-btn" :disabled="busy" @click="emit('passkey')">
      <Fingerprint class="absolute left-4 size-5" aria-hidden="true" />
      {{ t("web.login.passkey") }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { Fingerprint } from "lucide-vue-next";
import { onMounted, ref } from "vue";
import { startGoogleSignIn } from "../lib/google-sign-in";
import { lang, t } from "../lib/i18n";
import { loadTelegramWidget, openTelegramLogin } from "../lib/sign-in-widgets";
import GoogleLogo from "./GoogleLogo.vue";
import TelegramLogo from "./TelegramLogo.vue";

// A provider is shown only when its id is given: null hides it (not configured, or already connected).
const props = defineProps<{
  botId: number | null;
  googleClientId: string | null;
  /** Face ID, fingerprint or device PIN; the parent asks `passkeysWork` first. */
  passkey?: boolean;
  busy?: boolean;
  /** The bot's sign-in link; without it the button opens Telegram's own window, which asks for a phone number. */
  telegramHref?: string | null;
}>();
const emit = defineEmits<{
  telegram: [user: TelegramLoginUser | null];
  telegramOpened: [];
  passkey: [];
  unavailable: [];
}>();

const telegram = ref<"loading" | "ready" | "failed">("loading");

function openTelegram(): void {
  if (props.botId === null) return;
  if (!openTelegramLogin(props.botId, lang.value, (user) => emit("telegram", user))) emit("unavailable");
}

// Google answers by opening the page again (takeGoogleReturn). Blocked storage would leave that answer unproven.
function openGoogle(): void {
  if (!props.googleClientId) return;
  try {
    startGoogleSignIn(props.googleClientId, lang.value);
  } catch {
    emit("unavailable");
  }
}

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
});
</script>
