<template>
  <!-- The one place above a page that asks for attention; lib/banner.ts says who has it. -->
  <Transition name="collapse" mode="out-in" @after-enter="keepHeight">
    <div v-if="banner" :key="invitation ?? 'line'" class="collapse-box">
      <div ref="box" :data-banner="banner">
        <div v-if="invitation" class="mx-auto max-w-6xl px-4 pt-3 sm:px-6 md:px-8">
          <FirstSteps v-if="invitation === 'steps'" :steps="openSteps" @start="(id) => emit('start', id)" @hide="hide(hideFirstSteps)" />
          <RouteOffer v-else-if="invitation === 'route'" @open="emit('navigate', 'path')" @hide="hide(hideLevelOffer)" />
          <InstallBanner v-else @install="acceptInstallOffer" @later="hide(() => answerInstallOffer('later'))" />
        </div>
        <BannerLine v-else-if="banner === 'offline'" :icon="WifiOff" :text="t('web.pwa.offline')" />
        <BannerLine v-else-if="banner === 'update'" :icon="RefreshCw" :text="t('web.pwa.updateText')" :action="t('web.pwa.updateButton')" @act="applyUpdate" />
        <BannerLine v-else-if="banner === 'switched'" :text="t('web.push.switched')" :hide-label="t('web.push.noticeClose')" @hide="hide(() => (pushSwitched = false))" />
        <BannerLine
          v-else-if="banner === 'reward'"
          :text="t('web.rewards.new', { name: rewardNames(newRewards) })"
          href="/progress/"
          :hide-label="t('web.push.noticeClose')"
          @act="emit('navigate', 'progress')"
          @hide="hide(markRewardsSeen)"
        />
        <BannerLine
          v-else-if="banner === 'push'"
          :text="t('web.push.bannerText')"
          :action="t('web.push.bannerEnable')"
          :hide-label="t('web.push.bannerDismiss')"
          @act="acceptPushOffer"
          @hide="hide(declinePushOffer)"
        />
        <BannerLine
          v-else-if="banner === 'second-way'"
          :text="t('web.passkey.strip')"
          href="/settings/"
          :hide-label="t('web.push.noticeClose')"
          @act="openSecondWay"
          @hide="hide(endSecondWayOffer)"
        />
        <!-- Never closed while the site is in beta: it gives its place up only while there is something else to say. -->
        <BetaBar v-else />
      </div>
    </div>
  </Transition>
</template>

<script setup lang="ts">
import { RefreshCw, WifiOff } from "lucide-vue-next";
import { computed, onMounted, ref, useTemplateRef, watch } from "vue";
import { bannerFor, type InvitationId, isInvitation } from "../lib/banner";
import { rememberHeight, rememberSeen, restsNow } from "../lib/banner-memory";
import { type FirstStepId, hideFirstSteps, installOfferDue, openSteps } from "../lib/first-steps";
import { t } from "../lib/i18n";
import { shouldOfferGuide } from "../lib/install-guide";
import { inviteTokenIn } from "../lib/invite-link";
import { hideLevelOffer, levelOffered } from "../lib/level-offer";
import { me } from "../lib/me-store";
import { acceptPushOffer, autoSwitchToApp, declinePushOffer, pushOffer, pushSwitched } from "../lib/push-switch";
import {
  answerInstallOffer,
  applyUpdate,
  currentGuideKind,
  installOfferAnswered,
  offline,
  openInstallGuide,
  promptInstall,
  readGuideOffer,
  updateReady,
} from "../lib/pwa-runtime";
import { markRewardsSeen, rewardNames } from "../lib/rewards";
import { askForSignInSheet, endSecondWayOffer, secondWayOffer } from "../lib/second-way";
import { toast } from "../lib/toast";
import type { PageName } from "../lib/types";
import BannerLine from "./BannerLine.vue";
import BetaBar from "./BetaBar.vue";
import FirstSteps from "./FirstSteps.vue";
import InstallBanner from "./InstallBanner.vue";
import RouteOffer from "./RouteOffer.vue";

const props = defineProps<{ page: PageName; address: string }>();
const emit = defineEmits<{ navigate: [page: PageName]; start: [step: FirstStepId] }>();

const newRewards = computed(() => me.value?.newRewards ?? []);

// Read once per visit: a "Not now" from another tab waits for the next visit, not this one.
const guideOffer = readGuideOffer();
const guideKind = computed(currentGuideKind);
const installOffer = computed(
  () =>
    installOfferDue.value &&
    !installOfferAnswered.value &&
    shouldOfferGuide({ kind: guideKind.value, onboarding: false, offer: guideOffer, now: Date.now() }),
);

// Read once too: the third day's own visit must not end with the invitation gone.
const resting = { route: restsNow("route"), install: restsNow("install") };
const turn = ref<InvitationId | null>(null);

const banner = computed(() =>
  bannerFor({
    page: props.page,
    turn: turn.value,
    due: {
      offline: offline.value,
      update: updateReady.value,
      switched: pushSwitched.value,
      reward: newRewards.value.length > 0,
      push: pushOffer.value,
      "second-way": secondWayOffer.value,
      // Never above the word a friend's link brings.
      steps: openSteps.value.length > 0 && !inviteTokenIn(props.address),
      // How to study is one of the first steps: while they are open, it is not asked twice.
      route: levelOffered.value && openSteps.value.length === 0 && !resting.route,
      install: installOffer.value && !resting.install,
    },
  }),
);
const invitation = computed(() => (isInvitation(banner.value) ? banner.value : null));

watch(
  invitation,
  (id) => {
    if (!id) return;
    turn.value = id;
    rememberSeen(id);
  },
  { immediate: true },
);

const box = useTemplateRef<HTMLElement>("box");
function keepHeight(): void {
  if (box.value) rememberHeight(box.value.offsetHeight, invitation.value === null);
}
watch([banner, () => props.address], keepHeight, { flush: "post" });
onMounted(() => {
  keepHeight();
  void autoSwitchToApp();
});

/** Closed from the keyboard, the banner takes the focus with it: the page gets it. */
function hide(answer: () => void): void {
  answer();
  document.querySelector("main")?.focus({ preventScroll: true });
}

// The browser's own install window needs this very tap, so a browser that has one skips the guide.
async function acceptInstallOffer(): Promise<void> {
  if (guideKind.value !== "prompt") {
    openInstallGuide(true);
    return;
  }
  const accepted = await promptInstall();
  answerInstallOffer(accepted ? "done" : "later");
  if (accepted) toast(t("web.pwa.installed"));
}

function openSecondWay(): void {
  endSecondWayOffer();
  askForSignInSheet();
  emit("navigate", "settings");
}
</script>
