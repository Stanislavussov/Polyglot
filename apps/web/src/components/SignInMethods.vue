<template>
  <section v-if="methods" class="card mt-6 space-y-4" aria-labelledby="methods-title">
    <div>
      <h2 id="methods-title" class="text-xl font-semibold">{{ t("web.methods.title") }}</h2>
      <p class="mt-1 text-sm text-ink-muted">{{ t("web.methods.hint") }}</p>
    </div>

    <ul v-if="methods.length > 0" class="space-y-2">
      <li v-for="method in connected" :key="method.id" class="flex min-h-11 items-center justify-between gap-3">
        <span class="text-base">{{ method.name }}</span>
        <span class="flex items-center gap-1.5 text-sm text-ink-muted">
          <CircleCheck class="size-4" aria-hidden="true" />
          {{ t("web.methods.connected") }}
        </span>
      </li>
    </ul>

    <!-- The same buttons as the login page, so adding a way to sign in looks like signing in. -->
    <SignInButtons
      v-if="config && (config.botId !== null || config.googleClientId)"
      class="max-w-sm"
      :bot-id="config.botId"
      :google-client-id="config.googleClientId"
      :busy="linking"
      @telegram="(user) => user && link(() => api.linkTelegram(user))"
      @google="(credential) => link(() => api.linkGoogle(credential))"
      @unavailable="error = t('web.common.error')"
    />

    <p v-if="error" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ error }}</p>
  </section>
</template>

<script setup lang="ts">
import { CircleCheck } from "lucide-vue-next";
import { computed, onMounted, ref } from "vue";
import { ApiError, api } from "../lib/api";
import { t } from "../lib/i18n";
import { takeTelegramRedirect } from "../lib/sign-in-widgets";
import SignInButtons from "./SignInButtons.vue";

const PROVIDERS = [
  { id: "telegram", name: "Telegram" },
  { id: "google", name: "Google" },
] as const;

const methods = ref<string[] | null>(null);
const config = ref<{ botId: number | null; googleClientId: string | null } | null>(null);
const error = ref<string | null>(null);
const linking = ref(false);

const connected = computed(() => PROVIDERS.filter((provider) => methods.value?.includes(provider.id)));

// "taken": that Telegram or Google already has its own account. We never merge two accounts.
async function link(call: () => Promise<{ methods: string[] }>): Promise<void> {
  error.value = null;
  linking.value = true;
  try {
    methods.value = (await call()).methods;
    if (config.value) config.value = availableProviders(config.value, methods.value);
  } catch (failure) {
    const code = failure instanceof ApiError ? failure.status : 0;
    error.value = t(code === 409 ? "web.methods.taken" : "web.common.error");
  } finally {
    linking.value = false;
  }
}

function availableProviders(
  auth: { botId: number | null; googleClientId: string | null },
  current: string[],
): { botId: number | null; googleClientId: string | null } {
  return {
    botId: current.includes("telegram") ? null : auth.botId,
    googleClientId: current.includes("google") ? null : auth.googleClientId,
  };
}

onMounted(async () => {
  // Telegram may come back to this page with the login in the address instead of a popup message.
  const redirected = takeTelegramRedirect();
  try {
    const [auth, current] = await Promise.all([api.authConfig(), api.signInMethods()]);
    methods.value = current.methods;
    // A local run cannot use Telegram (it refuses localhost as a bot domain).
    const botId = auth.devLogin ? null : auth.botId;
    config.value = availableProviders({ botId, googleClientId: auth.googleClientId }, current.methods);
    if (redirected && config.value.botId !== null) await link(() => api.linkTelegram(redirected));
  } catch {
    error.value = t("web.common.error");
  }
});
</script>
