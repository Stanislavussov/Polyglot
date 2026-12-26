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

      <p v-if="onlyPasskey(ways.get())" class="rounded-2xl bg-surface-muted px-4 py-3 text-sm">{{ t("web.passkey.onlyWay") }}</p>

      <!-- The same buttons as the login page, so adding a way to sign in looks like signing in. -->
      <SignInButtons
        v-if="offered && (offered.botId !== null || offered.googleClientId || offered.passkey)"
        class="max-w-sm"
        :bot-id="offered.botId"
        :google-client-id="offered.googleClientId"
        :passkey="offered.passkey"
        :busy="linking"
        @passkey="ways.addPasskey"
        @telegram="(user) => user && ways.addTelegram(user)"
        @unavailable="ways.unavailable"
      />

      <p v-if="problem" role="alert" class="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{{ t(problem) }}</p>
    </div>
  </SettingsRow>
</template>

<script setup lang="ts">
import { CircleCheck, KeyRound } from "lucide-vue-next";
import { computed, onMounted } from "vue";
import { createSignInMethods, onlyPasskey } from "../client/sign-in";
import { t } from "../vue/i18n";
import { fieldsOf, useScreen } from "../vue/use-screen";
import SettingsRow from "./SettingsRow.vue";
import SignInButtons from "./SignInButtons.vue";

const PROVIDERS = computed(() => [
  { id: "telegram", name: "Telegram" },
  { id: "google", name: "Google" },
  // Offered again after it is added: each device can have a passkey of its own.
  { id: "passkey", name: t("web.login.passkey") },
]);

const ways = useScreen(createSignInMethods);
const { methods, offered, problem, linking } = fieldsOf(ways);
const open = computed({ get: () => ways.get().open, set: ways.show });
const connected = computed(() => PROVIDERS.value.filter(({ id }) => methods.value.includes(id)));

onMounted(ways.load);
</script>
