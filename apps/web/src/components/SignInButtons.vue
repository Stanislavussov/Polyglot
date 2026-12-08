<template>
  <div class="flex flex-col gap-3">
    <button
      v-if="botId !== null"
      type="button"
      class="provider-btn"
      :disabled="busy || telegram !== 'ready'"
      @click="openTelegram"
    >
      <TelegramLogo class="absolute left-3 size-5" />
      {{ t("web.login.button") }}
    </button>
    <!-- Google draws its button into this slot; the skeleton holds the place until it does, so nothing jumps. -->
    <div
      v-if="googleClientId"
      v-show="google !== 'failed'"
      class="relative h-10 w-full"
      :class="{ 'pointer-events-none opacity-60': busy }"
    >
      <div ref="googleSlot" class="flex h-10 w-full justify-center" :aria-hidden="google !== 'ready'"></div>
      <div v-if="google === 'loading'" class="skeleton absolute inset-0 rounded-full"></div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { lang, t } from "../lib/i18n";
import { loadTelegramWidget, openTelegramLogin, renderGoogleButton } from "../lib/sign-in-widgets";
import TelegramLogo from "./TelegramLogo.vue";

type WidgetState = "loading" | "ready" | "failed";

// A provider is shown only when its id is given: null hides it (not configured, or already connected).
const props = defineProps<{ botId: number | null; googleClientId: string | null; busy?: boolean }>();
const emit = defineEmits<{
  telegram: [user: TelegramLoginUser | null];
  google: [credential: string];
  unavailable: [];
}>();

const telegram = ref<WidgetState>("loading");
const google = ref<WidgetState>("loading");
const googleSlot = ref<HTMLElement | null>(null);

function openTelegram(): void {
  if (props.botId === null) return;
  if (!openTelegramLogin(props.botId, lang.value, (user) => emit("telegram", user))) emit("unavailable");
}

// Each provider loads on its own: a blocked telegram.org must not keep the Google button away, and back.
onMounted(() => {
  if (props.botId !== null) {
    loadTelegramWidget().then(
      () => (telegram.value = "ready"),
      () => {
        telegram.value = "failed";
        emit("unavailable");
      },
    );
  }
  if (props.googleClientId && googleSlot.value) {
    renderGoogleButton(googleSlot.value, props.googleClientId, lang.value, (credential) => emit("google", credential)).then(
      () => (google.value = "ready"),
      () => {
        google.value = "failed";
        emit("unavailable");
      },
    );
  }
});
</script>
