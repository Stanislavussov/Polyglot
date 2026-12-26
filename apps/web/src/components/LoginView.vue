<template>
  <main class="grid min-h-dvh place-items-center bg-canvas px-4 py-10">
    <div class="w-full max-w-sm">
      <p class="mb-4 rounded-2xl bg-primary-soft px-4 py-3 text-center text-sm text-primary-soft-fg">{{ t("web.login.beta") }}</p>
      <section class="card px-6 py-8 text-center sm:px-8 sm:py-10" aria-labelledby="login-title">
        <MonsterMark class="mx-auto size-14" />
        <h1 id="login-title" ref="title" tabindex="-1" class="outline-none mt-6 text-balance text-2xl font-bold tracking-tight">{{ t("web.login.title") }}</h1>
        <p v-if="promoCode" class="mt-3 text-base">{{ t("web.promo.loginHint") }}</p>
        <p v-else-if="invite" class="mt-3 text-base">{{ t(isWordToken(invite) ? "web.friends.loginWordHint" : "web.friends.loginHint") }}</p>

        <div class="mt-8">
          <button v-if="devLogin" type="button" class="btn-primary w-full" @click="enter(() => api.devLogin())">
            Dev login
          </button>
          <BotSignInWait v-else-if="waiting" :href="waiting.webHref" :code="waiting.code" @cancel="stopWaiting" />
          <PasskeyPanel
            v-else-if="choosingPasskey"
            :busy="notice === 'signing-in'"
            @sign-in="enter(signInWithPasskey, { whenCancelled: 'other-device' })"
            @sign-up="enter(signUpWithPasskey, { isNew: true })"
            @cancel="closePasskey"
          />
          <SignInButtons
            v-else-if="config"
            :bot-id="config.botId"
            :google-client-id="config.googleClientId"
            :telegram-href="config.botSignIn.href"
            :passkey="config.passkey && passkeysWork()"
            :busy="notice === 'signing-in'"
            @passkey="openPasskey"
            @telegram-opened="waitForBot(config.botSignIn, Date.now())"
            @unavailable="notice = 'unavailable'"
          />
          <div v-else-if="notice !== 'unavailable'" class="flex flex-col gap-3" aria-hidden="true">
            <div class="skeleton h-10 rounded-full"></div>
            <div class="skeleton h-10 rounded-full"></div>
          </div>
        </div>

        <!-- One slot: the hint for bot users, replaced by a message when there is one, so nothing jumps. -->
        <div class="mt-4" :class="{ 'min-h-11': !waiting && !choosingPasskey }" aria-live="polite">
          <p v-if="notice === 'signing-in'" class="flex items-center justify-center gap-2 text-sm text-ink-muted">
            <LoaderCircle class="size-4 animate-spin" aria-hidden="true" />
            {{ t("web.login.signingIn") }}
          </p>
          <p
            v-else-if="noticeText"
            role="alert"
            class="text-balance rounded-xl px-4 py-3 text-sm"
            :class="notice === 'cancelled' || notice === 'other-device' ? 'bg-surface-muted text-ink-muted' : 'bg-danger-soft text-danger'"
          >
            {{ noticeText }}
          </p>
          <!-- A reload, as the installed app has no reload button of its own; the address keeps the page to return to. -->
          <button v-if="notice === 'unavailable'" type="button" class="btn-secondary mt-3" @click="reload">{{ t("web.common.retry") }}</button>
          <p v-if="!notice && config && !waiting && !choosingPasskey" class="text-balance text-sm text-ink-muted">
            {{ t("web.login.botHint") }}
          </p>
        </div>

        <button
          v-if="config && phoneReady && !waiting && !choosingPasskey"
          type="button"
          :disabled="notice === 'signing-in'"
          class="mt-2 inline-flex min-h-11 items-center text-sm text-ink-muted underline underline-offset-4 hover:text-ink"
          @click="openPhoneLogin"
        >
          {{ t("web.login.byPhone") }}
        </button>
      </section>
      <p class="mt-6 text-balance text-center text-sm text-ink-muted">{{ t("web.legal.accept") }}</p>
      <LegalLinks class="justify-center" />
    </div>
  </main>
</template>

<script setup lang="ts">
import { isWordToken } from "@polyglot/core/word-link";
import { LoaderCircle } from "lucide-vue-next";
import { computed, nextTick, onMounted, onUnmounted, ref } from "vue";
import { api } from "../lib/api";
import { type BotSignIn, forgetBotSignIn, newBotSignIn, pollBotSignIn, savedBotSignIn } from "../lib/bot-sign-in";
import { claimDevice } from "../lib/device-data";
import { takeGoogleReturn } from "../lib/google-sign-in";
import { passkeyFailure, passkeysWork, signInWithPasskey, signUpWithPasskey } from "../lib/passkey";
import { returnPath } from "../lib/return-path";
import type { Me } from "../lib/types";
import { lang, setLang, t } from "../lib/i18n";
import { inviteTokenIn } from "../lib/invite-link";
import { promoCodeIn } from "../lib/promo";
import { inTelegramBrowser } from "../lib/pwa-runtime";
import { isStandalone } from "../lib/push";
import { withRetries } from "../lib/retry";
import { offerSecondWay } from "../lib/second-way";
import {
  loadTelegramWidget,
  openTelegramLogin,
  takeTelegramButtonLogin,
  takeTelegramRedirect,
} from "../lib/sign-in-widgets";
import BotSignInWait from "./BotSignInWait.vue";
import LegalLinks from "./LegalLinks.vue";
import MonsterMark from "./MonsterMark.vue";
import PasskeyPanel from "./PasskeyPanel.vue";
import SignInButtons from "./SignInButtons.vue";

type Notice = "signing-in" | "failed" | "cancelled" | "other-device" | "unavailable";
const NOTICE_TEXT: Record<Exclude<Notice, "signing-in">, string> = {
  failed: "web.login.failed",
  cancelled: "web.login.cancelled",
  "other-device": "web.passkey.otherDevice",
  unavailable: "web.login.unavailable",
};

// Telegram's phone-number window cannot be finished in Telegram's own browser, which covers the chat with the
// confirmation, nor in an installed app, where it opens as a separate browser that cannot answer this page.
const phoneWorks = !inTelegramBrowser() && !isStandalone();
const phoneReady = ref(false);
const config = ref<{ botId: number; botSignIn: BotSignIn; googleClientId: string | null; passkey: boolean } | null>(null);
const choosingPasskey = ref(false);
const title = ref<HTMLElement | null>(null);
const waiting = ref<BotSignIn | null>(null);
let stopPolling: (() => void) | null = null;
const promoCode = promoCodeIn(returnPath(window.location.search));
const invite = inviteTokenIn(returnPath(window.location.search));
const devLogin = ref(false);
const notice = ref<Notice | null>(null);
const noticeText = computed(() =>
  notice.value && notice.value !== "signing-in" ? t(NOTICE_TEXT[notice.value]) : null,
);

async function enter(
  login: () => Promise<Me>,
  { whenCancelled = "cancelled", isNew = false }: { whenCancelled?: Notice; isNew?: boolean } = {},
): Promise<void> {
  notice.value = "signing-in";
  try {
    const me = await login();
    claimDevice(me.id);
    // After claiming, which clears what the last person left here.
    if (isNew) offerSecondWay();
    await setLang(me.interfaceLang);
    window.location.replace(returnPath(window.location.search));
  } catch (error) {
    notice.value = passkeyFailure(error) === "cancelled" ? whenCancelled : "failed";
  }
}

function openPasskey(): void {
  notice.value = null;
  choosingPasskey.value = true;
}

async function closePasskey(): Promise<void> {
  notice.value = null;
  choosingPasskey.value = false;
  // The pressed button is gone with its panel.
  await nextTick();
  title.value?.focus();
}

function waitForBot(signIn: BotSignIn, since: number): void {
  stopPolling?.();
  notice.value = null;
  waiting.value = signIn;
  stopPolling = pollBotSignIn(signIn.secret, since, api.claimBotSignIn, {
    signedIn: (me) => {
      waiting.value = null;
      void enter(async () => me);
    },
    ended: (reason) => {
      void stopWaiting();
      notice.value = reason === "expired" ? "cancelled" : "failed";
    },
  });
}

/** The next try gets a new link: a confirmation given to this one must not sign anyone in later. */
async function stopWaiting(): Promise<void> {
  stopPolling?.();
  stopPolling = null;
  forgetBotSignIn();
  const old = waiting.value;
  waiting.value = null;
  if (config.value && old) config.value.botSignIn = await newBotSignIn(old.botUrl);
}

function openPhoneLogin(): void {
  if (config.value && !openTelegramLogin(config.value.botId, lang.value, onTelegram)) notice.value = "unavailable";
}

// null: the Telegram window was closed before the learner confirmed.
function onTelegram(user: TelegramLoginUser | null): void {
  if (user) void enter(() => api.loginWithTelegram(user));
  else notice.value = "cancelled";
}

onUnmounted(() => stopPolling?.());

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
      // An installed app may be restarted while the learner is in Telegram: pick the same sign-in up again.
      const saved = await savedBotSignIn(auth.botLoginUrl, Date.now());
      config.value = {
        botId: auth.botId,
        botSignIn: saved?.signIn ?? (await newBotSignIn(auth.botLoginUrl)),
        googleClientId: auth.googleClientId,
        passkey: auth.passkey,
      };
      if (saved) waitForBot(saved.signIn, saved.since);
      // A blocked telegram.org only takes this second way away.
      if (phoneWorks) void loadTelegramWidget().then(() => (phoneReady.value = true), () => undefined);
    }
  } catch {
    notice.value = "unavailable";
  }
}

onMounted(async () => {
  // Before anything else: inside Telegram's popup this hands the login back and closes the window.
  const redirected = takeTelegramButtonLogin() ?? takeTelegramRedirect();
  const google = takeGoogleReturn();
  // The page is already leaving for Settings, where Google was being added.
  if (google.kind === "elsewhere") return;
  await setLang(navigator.language.slice(0, 2));
  const credential = google.kind === "here" ? google.credential : null;
  if (redirected || credential) {
    await enter(() => (redirected ? api.loginWithTelegram(redirected) : api.loginWithGoogle(credential ?? "")));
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
  if (google.kind === "refused" && !notice.value) notice.value = "failed";
});
</script>
