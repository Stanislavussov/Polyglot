<template>
  <ShellSkeleton v-if="!ready" :label="t('web.common.loading')" :placeholder="page === 'translate' ? '…' : undefined" :onboarding="onboarding" />
  <div v-else class="flex min-h-dvh flex-col pt-14 md:flex-row md:pt-0">
    <!-- Onboarding shows no way out: the menu let learners skip into a translator with no languages. -->
    <aside
      v-if="!onboarding"
      class="app-sidebar relative hidden shrink-0 flex-col bg-sidebar md:sticky md:top-0 md:flex md:h-screen"
      :class="{ 'is-dragging': dragging }"
    >
      <div class="flex h-16 items-center gap-2 px-3">
        <div class="sb-label min-w-0 flex-1"><HomeLink class="w-fit max-w-full gap-2.5 pl-2" mark-size="size-8" @home="navigate('translate')" /></div>
        <SidebarTip :text="collapsed ? t('web.nav.expandMenu') : t('web.nav.collapseMenu')" :collapsed="collapsed">
          <button
            type="button"
            class="grid size-11 shrink-0 place-items-center rounded-full text-sidebar-muted transition-colors hover:bg-sidebar-hover hover:text-sidebar-fg"
            :aria-label="collapsed ? t('web.nav.expandMenu') : t('web.nav.collapseMenu')"
            :aria-expanded="!collapsed"
            @click="toggleSidebar"
          >
            <PanelLeft class="size-5" aria-hidden="true" />
          </button>
        </SidebarTip>
      </div>
      <div class="min-h-0 flex-1 overflow-y-auto overflow-x-hidden"><NavList :page="page" :collapsed="collapsed" @navigate="navigate" /></div>
      <UserMenu :active="page === 'extension' || page === 'promo'" :collapsed="collapsed" @navigate="navigate" />
      <div
        class="group absolute inset-y-0 -right-1.5 z-20 w-3 cursor-col-resize"
        role="separator"
        aria-orientation="vertical"
        :aria-label="collapsed ? t('web.nav.expandMenu') : t('web.nav.collapseMenu')"
        @pointerdown="startDrag"
        @dblclick="toggleSidebar"
      >
        <div :class="['mx-auto h-full w-0.5 transition-colors', dragging ? 'bg-accent' : 'group-hover:bg-accent/60']" />
      </div>
    </aside>

    <!-- Fixed, with the page padded under it, not sticky: iOS left a sticky header stranded mid-screen once the
         page scrolled back under it (seen on the word page), while the fixed dock stayed put. -->
    <header class="fixed inset-x-0 top-0 z-30 flex h-14 items-center gap-3 top-bar px-3 text-sidebar-fg md:hidden">
      <HomeLink class="gap-2 px-1" mark-size="size-7" :off="onboarding" @home="navigate('translate')" />
      <!-- On the right, as in DeepL: the logo leads, the menu waits under the right thumb. -->
      <button
        v-if="!onboarding"
        type="button"
        class="relative ml-auto grid size-11 place-items-center rounded-full hover:bg-sidebar-hover"
        :aria-label="friendNews ? `${t('web.nav.openMenu')}. ${t('web.friends.news', { n: friendNews })}` : t('web.nav.openMenu')"
        @click="drawerOpen = true"
      >
        <Menu class="size-6" aria-hidden="true" />
        <NewsBadge v-if="friendNews" class="top-0.5" />
      </button>
    </header>

    <DialogRoot v-if="!onboarding" v-model:open="drawerOpen">
      <DialogPortal>
        <DialogOverlay class="fixed inset-0 z-40 bg-scrim opacity-[0.32] md:hidden" />
        <DialogContent
          class="fixed inset-y-0 right-0 z-50 flex w-72 max-w-[85vw] flex-col rounded-l-2xl bg-surface text-sidebar-fg shadow-level1 md:hidden"
          :aria-describedby="undefined"
        >
          <!-- The header behind already shows the name: the drawer keeps it for screen readers only. -->
          <div class="flex h-12 items-center justify-end px-3">
            <DialogTitle class="sr-only">Polyglot Monster</DialogTitle>
            <DialogClose
              class="grid size-11 place-items-center rounded-full hover:bg-sidebar-hover"
              :aria-label="t('web.nav.closeMenu')"
            >
              <X class="size-5" aria-hidden="true" />
            </DialogClose>
          </div>
          <!-- The dock's pages too: new learners looked for them here (owner, 2026-12-24). -->
          <div class="min-h-0 flex-1 overflow-y-auto"><NavList :page="page" @navigate="navigate" /></div>
          <UserMenu :active="page === 'extension' || page === 'promo'" @navigate="navigate" @close="drawerOpen = false" />
        </DialogContent>
      </DialogPortal>
    </DialogRoot>

    <main tabindex="-1" class="relative flex min-w-0 flex-1 flex-col outline-none">
      <!-- In onboarding too: walking it is what a test account is for. -->
      <TestAccountBar />
      <!-- No way to close it while the site is in beta. Not in onboarding, which has one thing to finish. -->
      <BetaBar v-if="!onboarding" />
      <!-- Silent by default: a reward just earned shows once, the install offer only on the start page, never over a task. -->
      <Transition name="collapse">
        <div v-if="stripNews" class="collapse-box">
          <div>
            <TopStrip
              v-if="stripNews === 'second-way'"
              :text="t('web.passkey.strip')"
              href="/settings/"
              :hide-label="t('web.push.noticeClose')"
              @open="openSecondWay"
              @hide="client.secondWay.end"
            />
            <TopStrip
              v-else-if="stripNews === 'reward'"
              :text="t('web.rewards.new', { name: rewardNames(t, shell.newRewards()) })"
              href="/progress/"
              :hide-label="t('web.push.noticeClose')"
              @open="navigate('progress')"
              @hide="client.open(markRewardsSeen)"
            />
            <InstallBanner v-else @install="client.install.accept" @later="client.install.answer('later')" />
          </div>
        </div>
      </Transition>
      <div v-if="updateReady || offline" class="mx-auto max-w-6xl px-4 pt-3 sm:px-6 md:px-8">
        <div v-if="updateReady" class="flex flex-wrap items-center gap-2 rounded-2xl bg-primary-soft px-4 py-3 text-sm text-primary-soft-fg">
          <RefreshCw class="size-5 shrink-0" aria-hidden="true" />
          <span class="min-w-0 flex-1">{{ t("web.pwa.updateText") }}</span>
          <button type="button" class="btn-primary" @click="client.updates.apply">{{ t("web.pwa.updateButton") }}</button>
        </div>
        <p v-else role="status" class="flex items-center gap-2 rounded-2xl bg-surface-muted px-4 py-3 text-sm text-ink-muted">
          <WifiOff class="size-5 shrink-0" aria-hidden="true" />
          <span class="min-w-0 flex-1">{{ t("web.pwa.offline") }}</span>
        </p>
      </div>
      <div v-if="pushOffer || pushSwitched" class="mx-auto max-w-6xl px-4 pt-3 sm:px-6 md:px-8">
        <div v-if="pushOffer" class="flex flex-wrap items-center gap-2 rounded-2xl bg-primary-soft px-4 py-3 text-sm text-primary-soft-fg">
          <span class="min-w-0 flex-1">{{ t("web.push.bannerText") }}</span>
          <button type="button" class="btn-primary" @click="pushes.accept">{{ t("web.push.bannerEnable") }}</button>
          <button type="button" class="btn-secondary" @click="pushes.decline">{{ t("web.push.bannerDismiss") }}</button>
        </div>
        <p v-else role="status" class="flex items-center gap-2 rounded-2xl bg-primary-soft px-4 py-3 text-sm text-primary-soft-fg">
          <span class="min-w-0 flex-1">{{ t("web.push.switched") }}</span>
          <button type="button" class="-my-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-surface" :aria-label="t('web.push.noticeClose')" @click="pushes.noticeRead">
            <X class="size-4" aria-hidden="true" />
          </button>
        </p>
      </div>
      <!-- Phones: room under the page for the quick buttons. A flex column that fills the screen, so a chat page can
           set its question box at the foot of the screen even when the conversation is short. -->
      <div
        class="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 pb-[calc(var(--dock-h)+var(--bar-room,0px)+1.5rem)] pt-6 sm:px-6 md:px-8 md:py-10"
        :style="{ '--dock-h': `${dockHeight + pathBarHeight}px`, '--bar-gap': pathBarHeight ? '0.5rem' : undefined }"
      >
        <!-- Folds away: the last step may be done right under it. -->
        <Transition name="collapse">
          <div v-if="stepsLeft.length" class="collapse-box">
            <div><FirstSteps class="mb-6" :steps="stepsLeft" @start="startStep" @hide="client.firstSteps.hide" /></div>
          </div>
        </Transition>
        <!-- One invitation at a time: the first steps come first. -->
        <LevelOffer v-if="shell.levelOffered(page)" class="mb-6" @open="setOut" @hide="client.firstSteps.hideLevelOffer" />
        <LockedPage v-if="closedPage" :id="closedPage" :title="t(PAGE_TITLE[page])" />
        <component :is="content" v-else :key="`${address}#${visit}`" />
        <PathBar v-if="pathBar" :stage="pathBar.stage" :page="page" @go="follow" />
      </div>
    </main>
    <MobileDock v-if="!onboarding" :page="page" @navigate="navigate" />
    <InstallGuide />
    <FirstStepSheet :step="stepOpen === 'reminders' ? null : stepOpen" @close="stepOpen = null" />
    <NotificationSheet :open="stepOpen === 'reminders'" @close="stepOpen = null" @close-auto-focus="returnToFirstSteps" />
    <ShareWordSheet />
    <ReportSheet />
    <PaidFeatureSheet :feature="plansFor" @close="closePlans" />
  </div>
  <AppToast />
</template>

<script setup lang="ts">
import { DialogClose, DialogContent, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from "reka-ui";
import { Menu, PanelLeft, RefreshCw, WifiOff, X } from "lucide-vue-next";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { markRewardsSeen, rewardNames } from "../client/progress";
import { createShell } from "../client/shell";
import { drawerSwipeAction, type SwipePoint } from "../lib/drawer-swipe";
import { useTouchScrollLock } from "../vue/touch-scroll-lock";
import { arrive, openAddress } from "../dom/came-from";
import { navigationStep } from "../lib/navigation";
import { client } from "../vue/client";
import { PAGE_PATH, PAGE_TITLE, pageAt } from "../lib/pages";
import { t } from "../vue/i18n";
import type { FirstStepId } from "../client/first-steps";
import { returnToFirstSteps } from "../vue/first-steps";
import { inviteTokenIn } from "../lib/invite-link";
import { friendNews } from "../vue/friend-news";
import { ownMonster } from "../vue/own-monster";
import { fieldsOf, useScreen } from "../vue/use-screen";
import { showTabIcon } from "../dom/tab-icon";
import type { PageName } from "../lib/types";
import { welcomeUrl } from "../lib/return-path";
import { dockHeight, pathBarHeight } from "../vue/mobile-dock";
import BetaBar from "./BetaBar.vue";
import FirstSteps from "./FirstSteps.vue";
import FirstStepSheet from "./FirstStepSheet.vue";
import ConnectExtensionView from "./ConnectExtensionView.vue";
import DictionaryView from "./DictionaryView.vue";
import ExpressionsView from "./ExpressionsView.vue";
import GrammarCheckView from "./GrammarCheckView.vue";
import HomeLink from "./HomeLink.vue";
import GamesView from "./GamesView.vue";
import LearnView from "./LearnView.vue";
import LevelOffer from "./LevelOffer.vue";
import LessonView from "./LessonView.vue";
import MistakesView from "./MistakesView.vue";
import TalkView from "./TalkView.vue";
import LockedPage from "./LockedPage.vue";
import LockView from "./LockView.vue";
import MentorChatView from "./MentorChatView.vue";
import NavList from "./NavList.vue";
import NewsBadge from "./NewsBadge.vue";
import NotificationSheet from "./NotificationSheet.vue";
import MobileDock from "./MobileDock.vue";
import MonsterView from "./MonsterView.vue";
import PaidFeatureSheet from "./PaidFeatureSheet.vue";
import { planRowIn } from "../lib/plan-rows";
import { closePlans, plansFor, showPlansFor } from "../vue/paid-features";
import PathBar from "./PathBar.vue";
import PathView from "./PathView.vue";
import PlanView from "./PlanView.vue";
import PromoView from "./PromoView.vue";
import ReportSheet from "./ReportSheet.vue";
import ReviewView from "./ReviewView.vue";
import SettingsView from "./SettingsView.vue";
import { captureEarlyInput, rememberTitle } from "../vue/early-input";
import AppToast from "./AppToast.vue";
import InstallBanner from "./InstallBanner.vue";
import InstallGuide from "./InstallGuide.vue";
import ShareWordSheet from "./ShareWordSheet.vue";
import ShellSkeleton from "./ShellSkeleton.vue";
import TestAccountBar from "./TestAccountBar.vue";
import TopStrip from "./TopStrip.vue";
import TranslateView from "./TranslateView.vue";
import ArticlesView from "./ArticlesView.vue";
import VideosView from "./VideosView.vue";
import FriendsView from "./FriendsView.vue";
import FriendView from "./FriendView.vue";
import FriendWordsView from "./FriendWordsView.vue";
import ExplainView from "./ExplainView.vue";
import FeedView from "./FeedView.vue";
import KidsView from "./KidsView.vue";
import MemesView from "./MemesView.vue";
import RulesView from "./RulesView.vue";
import RunView from "./RunView.vue";
import RadioView from "./RadioView.vue";
import SlopeView from "./SlopeView.vue";
import SnakeView from "./SnakeView.vue";
import WordAskView from "./WordAskView.vue";
import WordPickerView from "./WordPickerView.vue";
import WelcomeView from "./WelcomeView.vue";
import UserMenu from "./UserMenu.vue";
import SidebarTip from "./SidebarTip.vue";
import { useSidebar } from "../vue/use-sidebar";

const props = defineProps<{ page: PageName }>();

const shell = useScreen(createShell);
const { ready } = fieldsOf(shell);
const { pushes } = client;
const { offered: pushOffer, switched: pushSwitched } = fieldsOf(pushes);
const { ready: updateReady } = fieldsOf(client.updates);
const { offline } = fieldsOf(client.connection);

const views = {
  translate: TranslateView,
  dictionary: DictionaryView,
  review: ReviewView,
  progress: PathView,
  welcome: WelcomeView,
  settings: SettingsView,
  plan: PlanView,
  learn: LearnView,
  games: GamesView,
  mentor: MentorChatView,
  rules: RulesView,
  grammar: GrammarCheckView,
  expressions: ExpressionsView,
  memes: MemesView,
  pick: WordPickerView,
  videos: VideosView,
  articles: ArticlesView,
  talk: TalkView,
  lesson: LessonView,
  mistakes: MistakesView,
  snake: SnakeView,
  feed: FeedView,
  explain: ExplainView,
  run: RunView,
  lock: LockView,
  slope: SlopeView,
  radio: RadioView,
  kids: KidsView,
  ask: WordAskView,
  extension: ConnectExtensionView,
  promo: PromoView,
  monster: MonsterView,
  friends: FriendsView,
  friend: FriendView,
  words: FriendWordsView,
  path: PathView,
} as const;

function setTitle(target: PageName): void {
  document.title = `${t(PAGE_TITLE[target])} — Polyglot Monster`;
}

// Each page is its own Astro document; switching views in place keeps the menu from re-rendering on every click.
const page = ref<PageName>(props.page);
// The key of the view: the same page under another address (the Dictionary tab while a word is picked for a friend)
// starts anew, while Back held inside a kids lesson, which keeps the address, does not restart it.
const addressNow = (): string => window.location.pathname + window.location.search;
const address = ref(addressNow());
/** Goes up when the menu opens the view anew under the key it already has: a page moves on inside itself without telling. */
const visit = ref(0);
const content = computed(() => views[page.value]);
const closedPage = computed(() => shell.closed(page.value));
const pathBar = computed(() => shell.pathBar(page.value, new URL(address.value, window.location.origin).search));
const onboarding = computed(() => page.value === "welcome");

function show(target: PageName): void {
  page.value = target;
  address.value = addressNow();
  setTitle(target);
  drawerOpen.value = false;
}

function setOut(): void {
  shell.setOut();
  navigate("path");
}

function navigate(target: PageName): void {
  if (navigationStep(target, page.value, window.location.search) === "top") {
    drawerOpen.value = false;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
    return;
  }
  openAddress(PAGE_PATH[target]);
  const left = address.value;
  show(target);
  if (address.value === left) visit.value++;
}

/** To an address with more in it than the page: the next stage of the Path. */
function follow(href: string): void {
  openAddress(href);
  onPopState();
  window.scrollTo({ top: 0 });
}

function onPopState(): void {
  const target = pageAt(window.location.pathname);
  if (!target) {
    window.location.reload();
    return;
  }
  const left = address.value;
  show(target);
  // What was pressed is gone or says something else now.
  if (address.value !== left) document.querySelector("main")?.focus({ preventScroll: true });
}
// Before any page draws its way back.
arrive();
// Before the first render replaces the static fallback, which may already hold typed text.
captureEarlyInput();
watch(ownMonster, showTabIcon, { immediate: true });
const drawerOpen = ref(false);
useTouchScrollLock(drawerOpen);
const { collapsed, dragging, toggle: toggleSidebar, startDrag } = useSidebar();

onMounted(async () => {
  if (!(await shell.open(props.page))) {
    window.location.replace(welcomeUrl(window.location.pathname, window.location.search));
    return;
  }
  setTitle(page.value);
  const askedFor = planRowIn(window.location.search);
  if (!askedFor) return;
  // Out of the address first, or a reload would open the plans again.
  window.history.replaceState(window.history.state, "", window.location.pathname);
  showPlansFor(askedFor);
});

const stepsLeft = computed(() =>
  shell.stepsLeft(page.value, inviteTokenIn(window.location.pathname + window.location.search) !== null),
);

const stepOpen = ref<FirstStepId | null>(null);

function startStep(id: FirstStepId): void {
  stepOpen.value = id;
  shell.startStep(id);
}

const stripNews = computed(() => shell.strip(page.value));

// Each page's title, for the next visit's loader (switches happen in place, so watch the page too).
watch([ready, page], ([isReady]) => {
  if (isReady) void nextTick(rememberTitle);
});

watch([ready, page], ([isReady, current]) => {
  if (isReady) shell.shows(current);
});

function openSecondWay(): void {
  client.secondWay.accept();
  navigate("settings");
}

let swipeStart: SwipePoint | null = null;

function onTouchStart(event: TouchEvent): void {
  const touch = event.touches[0];
  swipeStart = event.touches.length === 1 && touch ? { x: touch.clientX, y: touch.clientY } : null;
}

function onTouchEnd(event: TouchEvent): void {
  const touch = event.changedTouches[0];
  if (!swipeStart || !touch || window.matchMedia("(min-width: 768px)").matches) return;
  const action = drawerSwipeAction(swipeStart, { x: touch.clientX, y: touch.clientY }, drawerOpen.value, window.innerWidth);
  swipeStart = null;
  if (action) drawerOpen.value = action === "open";
}

onMounted(() => {
  window.addEventListener("touchstart", onTouchStart, { passive: true });
  window.addEventListener("touchend", onTouchEnd, { passive: true });
  window.addEventListener("popstate", onPopState);
});

onBeforeUnmount(() => {
  window.removeEventListener("touchstart", onTouchStart);
  window.removeEventListener("touchend", onTouchEnd);
  window.removeEventListener("popstate", onPopState);
});
</script>
