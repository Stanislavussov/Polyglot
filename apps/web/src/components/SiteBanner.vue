<template>
  <!-- The one place above a page that asks for attention; client/banner.ts says who has it. -->
  <Transition name="collapse" mode="out-in" @after-enter="keepHeight">
    <div v-if="banner" :key="invitation ?? 'line'" class="collapse-box">
      <div ref="box" :data-banner="banner">
        <div v-if="invitation" class="mx-auto max-w-6xl px-4 pt-3 sm:px-6 md:px-8">
          <FirstSteps v-if="invitation === 'steps'" :steps="firstSteps.open()" @start="(id) => emit('start', id)" @hide="hide(firstSteps.hide)" />
          <RouteOffer v-else-if="invitation === 'route'" @open="emit('navigate', 'path')" @hide="hide(firstSteps.hideLevelOffer)" />
          <InstallBanner v-else @install="install.accept" @later="hide(() => install.answer('later'))" />
        </div>
        <BannerLine v-else-if="banner === 'offline'" :icon="WifiOff" :text="t('web.pwa.offline')" />
        <BannerLine v-else-if="banner === 'update'" :icon="RefreshCw" :text="t('web.pwa.updateText')" :action="t('web.pwa.updateButton')" @act="updates.apply" />
        <BannerLine v-else-if="banner === 'switched'" :text="t('web.push.switched')" :hide-label="t('web.push.noticeClose')" @hide="hide(pushes.noticeRead)" />
        <BannerLine
          v-else-if="banner === 'reward'"
          :text="t('web.rewards.new', { name: rewardNames(t, newRewards) })"
          href="/progress/"
          :hide-label="t('web.push.noticeClose')"
          @act="emit('navigate', 'progress')"
          @hide="hide(() => client.open(markRewardsSeen))"
        />
        <BannerLine
          v-else-if="banner === 'push'"
          :text="t('web.push.bannerText')"
          :action="t('web.push.bannerEnable')"
          :hide-label="t('web.push.bannerDismiss')"
          @act="pushes.accept"
          @hide="hide(pushes.decline)"
        />
        <BannerLine
          v-else-if="banner === 'second-way'"
          :text="t('web.passkey.strip')"
          href="/settings/"
          :hide-label="t('web.push.noticeClose')"
          @act="openSecondWay"
          @hide="hide(secondWay.end)"
        />
        <!-- Never closed while the site is in beta: it gives its place up only while there is something else to say. -->
        <BetaBar v-else />
      </div>
    </div>
  </Transition>
</template>

<script setup lang="ts">
import { RefreshCw, WifiOff } from "lucide-vue-next";
import { computed, onMounted, useTemplateRef, watch } from "vue";
import { createBanner } from "../client/banner";
import type { FirstStepId } from "../client/first-steps";
import { markRewardsSeen, rewardNames } from "../client/progress";
import type { PageName } from "../lib/types";
import { client } from "../vue/client";
import { t } from "../vue/i18n";
import { me } from "../vue/me";
import { useScreen } from "../vue/use-screen";
import BannerLine from "./BannerLine.vue";
import BetaBar from "./BetaBar.vue";
import FirstSteps from "./FirstSteps.vue";
import InstallBanner from "./InstallBanner.vue";
import RouteOffer from "./RouteOffer.vue";

const props = defineProps<{ page: PageName; address: string }>();
const emit = defineEmits<{ navigate: [page: PageName]; start: [step: FirstStepId] }>();

const { firstSteps, install, pushes, secondWay, updates } = client;
const place = useScreen(createBanner);
const banner = computed(() => place.on(props.page, props.address));
const invitation = computed(() => place.invitationOn(props.page, props.address));
const newRewards = computed(() => me.value?.newRewards ?? []);

watch(invitation, (id) => id && place.shown(id), { immediate: true });

const box = useTemplateRef<HTMLElement>("box");
function keepHeight(): void {
  if (box.value) place.keepHeight(window.location.pathname, box.value.offsetHeight, invitation.value === null);
}
watch([banner, () => props.address], keepHeight, { flush: "post" });
onMounted(() => {
  keepHeight();
  void pushes.autoSwitch();
});

/** Closed from the keyboard, the banner takes the focus with it: the page gets it. */
function hide(answer: () => void): void {
  answer();
  document.querySelector("main")?.focus({ preventScroll: true });
}

function openSecondWay(): void {
  secondWay.accept();
  emit("navigate", "settings");
}
</script>
