<template>
  <main class="grid min-h-dvh place-items-center bg-canvas px-4 py-10">
    <div class="w-full max-w-sm">
      <p class="mb-4 rounded-2xl bg-primary-soft px-4 py-3 text-center text-sm text-primary-soft-fg">{{ t("web.login.beta") }}</p>
      <section class="card px-6 py-8 text-center sm:px-8 sm:py-10" aria-labelledby="login-title">
        <MonsterMark class="mx-auto size-14" />
        <h1 id="login-title" class="mt-6 text-2xl font-bold tracking-tight">{{ t("web.login.title") }}</h1>
        <p v-if="promoCode" class="mt-3 text-base">{{ t("web.promo.loginHint") }}</p>
        <p v-else-if="invite" class="mt-3 text-base">{{ t(isWordToken(invite) ? "web.friends.loginWordHint" : "web.friends.loginHint") }}</p>

        <div class="mt-8">
          <button v-if="devLogin" type="button" class="btn-primary w-full" @click="enter(() => api.devLogin())">
            Dev login
          </button>
          <SignInButtons
            v-else-if="config"
            :bot-id="config.botId"
            :google-client-id="config.googleClientId"
            :telegram-href="throughBot ? config.botLoginUrl : null"
            :busy="notice === 'signing-in'"
            @telegram="onTelegram"
            @google="(credential) => enter(() => api.loginWithGoogle(credential))"
            @unavailable="notice = 'unavailable'"
          />
          <div v-else-if="notice !== 'unavailable'" class="flex flex-col gap-3" aria-hidden="true">
            <div class="skeleton h-10 rounded-full"></div>
            <div class="skeleton h-10 rounded-full"></div>
          </div>
        </div>

        <!-- One slot: the hint for bot users, replaced by a message when there is one, so nothing jumps. -->
        <div class="mt-4 min-h-11" aria-live="polite">
          <p v-if="notice === 'signing-in'" class="flex items-center justify-center gap-2 text-sm text-ink-muted">
            <LoaderCircle class="size-4 animate-spin" aria-hidden="true" />
            {{ t("web.login.signingIn") }}
          </p>
          <p
            v-else-if="noticeText"
            role="alert"
            class="rounded-xl px-4 py-3 text-sm"
            :class="notice === 'cancelled' ? 'bg-surface-muted text-ink-muted' : 'bg-danger-soft text-danger'"
          >
            {{ noticeText }}
          </p>
          <!-- A reload, as the installed app has no reload button of its own; the address keeps the page to return to. -->
          <button v-if="notice === 'unavailable'" type="button" class="btn-secondary mt-3" @click="reload">{{ t("web.common.retry") }}</button>
          <p v-if="!notice && config && config.botId !== null" class="text-sm text-ink-muted">
            {{ t(throughBot ? "web.login.viaBotHint" : "web.login.botHint") }}
          </p>
        </div>

        <a
          v-if="config && config.botId !== null && !throughBot"
          :href="config.botLoginUrl"
          class="mt-2 inline-flex min-h-11 items-center text-sm text-ink-muted underline underline-offset-4 hover:text-ink"
        >
          {{ t("web.login.viaBot") }}
        </a>
      </section>
    </div>
  </main>
</template>

<script setup lang="ts">
import { isWordToken } from "@polyglot/core/word-link";
import { LoaderCircle } from "lucide-vue-next";
import { computed, onMounted, ref } from "vue";
import { api } from "../lib/api";
import { claimDevice } from "../lib/device-data";
import { botLoginLink, returnPath } from "../lib/return-path";
import type { Me } from "../lib/types";
import { setLang, t } from "../lib/i18n";
import { inviteTokenIn } from "../lib/invite-link";
import { promoCodeIn } from "../lib/promo";
import { inTelegramBrowser } from "../lib/pwa-runtime";
import { withRetries } from "../lib/retry";
import { takeTelegramButtonLogin, takeTelegramRedirect } from "../lib/sign-in-widgets";
import MonsterMark from "./MonsterMark.vue";
import SignInButtons from "./SignInButtons.vue";

type Notice = "signing-in" | "failed" | "cancelled" | "unavailable";
const NOTICE_TEXT: Record<Exclude<Notice, "signing-in">, string> = {
  failed: "web.login.failed",
  cancelled: "web.login.cancelled",
  unavailable: "web.login.unavailable",
};

// Telegram's own browser covers the chat where Telegram asks to confirm a phone number, so the
// widget cannot be finished there; the bot's sign-in button needs no number.
const throughBot = inTelegramBrowser();
const config = ref<{ botId: number | null; botLoginUrl: string; googleClientId: string | null } | null>(null);
const promoCode = promoCodeIn(returnPath(window.location.search));
const invite = inviteTokenIn(returnPath(window.location.search));
const devLogin = ref(false);
const notice = ref<Notice | null>(null);
const noticeText = computed(() =>
  notice.value && notice.value !== "signing-in" ? t(NOTICE_TEXT[notice.value]) : null,
);

async function enter(login: () => Promise<Me>): Promise<void> {
  notice.value = "signing-in";
  try {
    const me = await login();
    claimDevice(me.id);
    await setLang(me.interfaceLang);
    window.location.replace(returnPath(window.location.search));
  } catch {
    notice.value = "failed";
  }
}

// null: the Telegram window was closed before the learner confirmed.
function onTelegram(user: TelegramLoginUser | null): void {
  if (user) void enter(() => api.loginWithTelegram(user));
  else notice.value = "cancelled";
}

function reload(): void {
  window.location.reload();
}

async function showSignIn(): Promise<void> {
  try {
    // A server restarting for a deploy is back in seconds: wait for it before giving up.
    const auth = await withRetries(() => api.authConfig(), [1000, 3000]);
    devLogin.value = auth.devLogin;
    // A local run cannot use Telegram (it refuses localhost as a bot domain), so dev login replaces it.
    if (!auth.devLogin) {
      config.value = {
        botId: auth.botId,
        botLoginUrl: botLoginLink(auth.botLoginUrl, window.location.search),
        googleClientId: auth.googleClientId,
      };
    }
  } catch {
    notice.value = "unavailable";
  }
}

onMounted(async () => {
  // Before anything else: inside Telegram's popup this hands the login back and closes the window.
  const redirected = takeTelegramButtonLogin() ?? takeTelegramRedirect();
  await setLang(navigator.language.slice(0, 2));
  if (redirected) {
    await enter(() => api.loginWithTelegram(redirected));
    // Refused (an old link, say): without the buttons "try again" would be a dead end.
    if (notice.value === "failed") await showSignIn();
    return;
  }
  // An open session skips the login; the lookup is silent on 401 because this is the login page.
  const existing = await api.me().catch(() => null);
  if (existing) {
    window.location.replace(returnPath(window.location.search));
    return;
  }
  await showSignIn();
});
</script>
