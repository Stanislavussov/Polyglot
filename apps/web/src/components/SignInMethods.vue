<template>
  <SettingsRow v-model:open="open" :icon="KeyRound" :title="t('web.methods.title')" :value="connected.map((method) => method.name).join(', ')">
    <div class="space-y-4">
      <p class="text-sm text-ink-muted">{{ t("web.methods.hint") }}</p>

      <ul v-if="connected.length > 0" class="space-y-2">
        <li v-for="method in connected" :key="method.id" class="flex min-h-11 items-center justify-between gap-3">
          <span class="text-base">{{ method.name }}</span>
          <span class="flex items-center gap-1.5 text-sm text-ink-muted">
            <CircleCheck class="size-4" aria-hidden="true" />
            {{ t("web.methods.connected") }}
          </span>
        </li>
      </ul>

      <p v-if="onlyPasskey" class="rounded-2xl bg-surface-muted px-4 py-3 text-sm">{{ t("web.passkey.onlyWay") }}</p>

      <!-- The same buttons as the login page, so adding a way to sign in looks like signing in. -->
      <SignInButtons
        v-if="config && (config.botId !== null || config.googleClientId || config.passkey)"
        class="max-w-sm"
        :bot-id="config.botId"
        :google-client-id="config.googleClientId"
        :passkey="config.passkey"
        :busy="linking"
        @passkey="link(addPasskey)"
        @telegram="(user) => user && link(() => api.linkTelegram(user))"
        @unavailable="error = t('web.common.error')"
      />

      <p v-if="error" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ error }}</p>
    </div>
  </SettingsRow>
</template>

<script setup lang="ts">
import { ApiError } from "../lib/api-error";
import { CircleCheck, KeyRound } from "lucide-vue-next";
import { computed, onMounted, ref } from "vue";
import { api } from "../platform/api";
import { takeGoogleReturn } from "../lib/google-sign-in";
import { t } from "../vue/i18n";
import { addPasskey, passkeyFailure, passkeysWork } from "../lib/passkey";
import { endSecondWayOffer, takeSignInSheet } from "../lib/second-way";
import { loadSettings } from "../vue/settings";
import { takeTelegramRedirect } from "../lib/sign-in-widgets";
import SettingsRow from "./SettingsRow.vue";
import SignInButtons from "./SignInButtons.vue";

const PROVIDERS = computed(() => [
  { id: "telegram", name: "Telegram" },
  { id: "google", name: "Google" },
  // Offered again after it is added: each device can have a passkey of its own.
  { id: "passkey", name: t("web.login.passkey") },
]);

const methods = ref<string[] | null>(null);
interface Offered {
  botId: number | null;
  googleClientId: string | null;
  passkey: boolean;
}
const config = ref<Offered | null>(null);
const error = ref<string | null>(null);
const linking = ref(false);
const open = ref(takeSignInSheet());

const connected = computed(() => PROVIDERS.value.filter((provider) => methods.value?.includes(provider.id)));

const onlyPasskey = computed(() => methods.value?.length === 1 && methods.value[0] === "passkey");

// "taken": that Telegram or Google already has its own account. We never merge two accounts.
async function link(call: () => Promise<{ methods: string[] }>): Promise<void> {
  error.value = null;
  linking.value = true;
  try {
    methods.value = (await call()).methods;
    if (methods.value.length > 1) endSecondWayOffer();
    if (config.value) config.value = availableProviders(config.value, methods.value);
    // With Telegram come the reminders; a failure only leaves their row for the next visit.
    void loadSettings().catch(() => undefined);
  } catch (failure) {
    const passkey = passkeyFailure(failure);
    if (passkey === "cancelled") return;
    if (passkey === "on-device") {
      error.value = t("web.passkey.onDevice");
      return;
    }
    const code = failure instanceof ApiError ? failure.status : 0;
    error.value = t(code === 409 ? "web.methods.taken" : "web.common.error");
  } finally {
    linking.value = false;
  }
}

function availableProviders(auth: Offered, current: string[]): Offered {
  return {
    ...auth,
    botId: current.includes("telegram") ? null : auth.botId,
    googleClientId: current.includes("google") ? null : auth.googleClientId,
  };
}

onMounted(async () => {
  // Telegram may come back to this page with the login in the address instead of a popup message.
  const redirected = takeTelegramRedirect();
  const google = takeGoogleReturn();
  // The learner left from this sheet, so the answer waits in it.
  if (redirected || google.kind === "here") open.value = true;
  try {
    const [auth, current] = await Promise.all([api.authConfig(), api.signInMethods()]);
    methods.value = current.methods;
    // A local run cannot use Telegram (it refuses localhost as a bot domain).
    const botId = auth.devLogin ? null : auth.botId;
    config.value = availableProviders(
      { botId, googleClientId: auth.googleClientId, passkey: auth.passkey && passkeysWork() },
      current.methods,
    );
    if (redirected && config.value.botId !== null) await link(() => api.linkTelegram(redirected));
    const credential = google.kind === "here" ? google.credential : null;
    if (credential) await link(() => api.linkGoogle(credential));
  } catch {
    error.value = t("web.common.error");
  }
});
</script>
