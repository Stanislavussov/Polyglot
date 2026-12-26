<template>
  <main class="grid min-h-dvh place-items-center bg-canvas px-4 py-10">
    <div class="w-full max-w-sm">
      <p class="mb-4 rounded-2xl bg-primary-soft px-4 py-3 text-center text-sm text-primary-soft-fg">{{ t("web.login.beta") }}</p>
      <section class="card px-6 py-8 text-center sm:px-8 sm:py-10" aria-labelledby="login-title">
        <MonsterMark class="mx-auto size-14" />
        <h1 id="login-title" ref="title" tabindex="-1" class="outline-none mt-6 text-balance text-2xl font-bold tracking-tight">{{ t("web.login.title") }}</h1>
        <p v-if="promoCode" class="mt-3 text-base">{{ t("web.promo.loginHint") }}</p>
        <p v-else-if="invite" class="mt-3 text-base">{{ t(isWordToken(invite) ? "web.friends.loginWordHint" : isClimbToken(invite) ? "web.climb.loginHint" : "web.friends.loginHint") }}</p>

        <div class="mt-8">
          <button v-if="devLogin" type="button" class="btn-primary w-full" @click="login.enterAsDeveloper">
            Dev login
          </button>
          <BotSignInWait v-else-if="waiting" :href="waiting.webHref" :code="waiting.code" @cancel="login.stopWaiting" />
          <PasskeyPanel
            v-else-if="choosingPasskey"
            :busy="notice === 'signing-in'"
            @sign-in="login.usePasskey"
            @sign-up="login.makePasskey"
            @cancel="closePasskey"
          />
          <SignInButtons
            v-else-if="ways"
            :bot-id="ways.botId"
            :google-client-id="ways.googleClientId"
            :telegram-href="ways.botSignIn.href"
            :passkey="ways.passkey"
            :busy="notice === 'signing-in'"
            @passkey="login.choosePasskey(true)"
            @telegram-opened="login.waitForBot"
            @unavailable="login.unavailable"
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
            v-else-if="problem"
            role="alert"
            class="text-balance rounded-xl px-4 py-3 text-sm"
            :class="notice === 'cancelled' || notice === 'other-device' ? 'bg-surface-muted text-ink-muted' : 'bg-danger-soft text-danger'"
          >
            {{ t(problem) }}
          </p>
          <!-- A reload, as the installed app has no reload button of its own; the address keeps the page to return to. -->
          <button v-if="notice === 'unavailable'" type="button" class="btn-secondary mt-3" @click="reload">{{ t("web.common.retry") }}</button>
          <p v-if="!notice && ways && !waiting && !choosingPasskey" class="text-balance text-sm text-ink-muted">
            {{ t("web.login.botHint") }}
          </p>
        </div>

        <button
          v-if="ways && phoneReady && !waiting && !choosingPasskey"
          type="button"
          :disabled="notice === 'signing-in'"
          class="mt-2 inline-flex min-h-11 items-center text-sm text-ink-muted underline underline-offset-4 hover:text-ink"
          @click="login.openPhone"
        >
          {{ t("web.login.byPhone") }}
        </button>
      </section>
    </div>
  </main>
</template>

<script setup lang="ts">
import { isClimbToken, isWordToken } from "@polyglot/core/word-link";
import { LoaderCircle } from "lucide-vue-next";
import { computed, nextTick, onMounted, ref } from "vue";
import { createLogin, noticeText } from "../client/sign-in";
import { inviteTokenIn } from "../lib/invite-link";
import { promoCodeIn } from "../lib/promo";
import { returnPath } from "../lib/return-path";
import { t } from "../vue/i18n";
import { fieldsOf, useScreen } from "../vue/use-screen";
import BotSignInWait from "./BotSignInWait.vue";
import MonsterMark from "./MonsterMark.vue";
import PasskeyPanel from "./PasskeyPanel.vue";
import SignInButtons from "./SignInButtons.vue";

const next = returnPath(window.location.search);
const login = useScreen(createLogin, next);
const { ways, devLogin, notice, waiting, choosingPasskey, phoneReady } = fieldsOf(login);
const problem = computed(() => noticeText(login.get()));
const promoCode = promoCodeIn(next);
const invite = inviteTokenIn(next);
const title = ref<HTMLElement | null>(null);

async function closePasskey(): Promise<void> {
  login.choosePasskey(false);
  // The pressed button is gone with its panel.
  await nextTick();
  title.value?.focus();
}

function reload(): void {
  window.location.reload();
}

onMounted(login.open);
</script>
