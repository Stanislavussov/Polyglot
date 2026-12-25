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
              @hide="endSecondWayOffer"
            />
            <TopStrip
              v-else-if="stripNews === 'reward'"
              :text="t('web.rewards.new', { name: rewardNames(newRewards) })"
              href="/progress/"
              :hide-label="t('web.push.noticeClose')"
              @open="navigate('progress')"
              @hide="markRewardsSeen"
            />
            <InstallBanner v-else @install="acceptInstallOffer" @later="answerInstallOffer('later')" />
          </div>
        </div>
      </Transition>
      <div v-if="updateReady || offline" class="mx-auto max-w-6xl px-4 pt-3 sm:px-6 md:px-8">
        <div v-if="updateReady" class="flex flex-wrap items-center gap-2 rounded-2xl bg-primary-soft px-4 py-3 text-sm text-primary-soft-fg">
          <RefreshCw class="size-5 shrink-0" aria-hidden="true" />
          <span class="min-w-0 flex-1">{{ t("web.pwa.updateText") }}</span>
          <button type="button" class="btn-primary" @click="applyUpdate">{{ t("web.pwa.updateButton") }}</button>
        </div>
        <p v-else role="status" class="flex items-center gap-2 rounded-2xl bg-surface-muted px-4 py-3 text-sm text-ink-muted">
          <WifiOff class="size-5 shrink-0" aria-hidden="true" />
          <span class="min-w-0 flex-1">{{ t("web.pwa.offline") }}</span>
        </p>
      </div>
      <div v-if="pushOffer || pushSwitched" class="mx-auto max-w-6xl px-4 pt-3 sm:px-6 md:px-8">
        <div v-if="pushOffer" class="flex flex-wrap items-center gap-2 rounded-2xl bg-primary-soft px-4 py-3 text-sm text-primary-soft-fg">
          <span class="min-w-0 flex-1">{{ t("web.push.bannerText") }}</span>
          <button type="button" class="btn-primary" @click="acceptPushOffer">{{ t("web.push.bannerEnable") }}</button>
          <button type="button" class="btn-secondary" @click="declinePushOffer">{{ t("web.push.bannerDismiss") }}</button>
        </div>
        <p v-else role="status" class="flex items-center gap-2 rounded-2xl bg-primary-soft px-4 py-3 text-sm text-primary-soft-fg">
          <span class="min-w-0 flex-1">{{ t("web.push.switched") }}</span>
          <button type="button" class="-my-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-surface" :aria-label="t('web.push.noticeClose')" @click="pushSwitched = false">
            <X class="size-4" aria-hidden="true" />
          </button>
        </p>
      </div>
      <!-- Phones: room under the page for the quick buttons. A flex column that fills the screen, so a chat page can
           set its question box at the foot of the screen even when the conversation is short. -->
      <div
        class="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 pb-[calc(var(--dock-h)+var(--bar-room,0px)+1.5rem)] pt-6 sm:px-6 md:px-8 md:py-10"
        :style="{ '--dock-h': `${dockHeight}px` }"
      >
        <!-- Folds away: the last step may be done right under it. -->
        <Transition name="collapse">
          <div v-if="stepsLeft.length" class="collapse-box">
            <div><FirstSteps class="mb-6" :steps="stepsLeft" @start="startStep" @hide="hideFirstSteps" /></div>
          </div>
        </Transition>
        <!-- One invitation at a time: the first steps come first. -->
        <LevelOffer v-if="!stepsLeft.length && page === 'translate' && levelOffered" class="mb-6" @open="navigate('path')" @hide="hideLevelOffer" />
        <PathBar v-if="pathStage" class="mb-6" :stage="pathStage" @go="follow" />
        <LockedPage v-if="closedPage" :id="closedPage" :title="t(PAGE_TITLE[page])" />
        <component :is="content" v-else :key="address" />
      </div>
    </main>
    <MobileDock v-if="!onboarding" :page="page" @navigate="navigate" />
    <InstallGuide />
    <FirstStepSheet :step="stepOpen === 'reminders' ? null : stepOpen" @close="stepOpen = null" />
    <NotificationSheet :open="stepOpen === 'reminders'" @close="stepOpen = null" @close-auto-focus="returnToFirstSteps" />
    <ShareWordSheet />
    <ReportSheet />
    <PaidFeatureSheet :feature="plansFor" @close="plansFor = null" />
  </div>
  <AppToast />
</template>

<script setup lang="ts">
import { isGroupedFeatureId } from "@polyglot/core/paid-features";
import { DialogClose, DialogContent, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from "reka-ui";
import { Menu, PanelLeft, RefreshCw, WifiOff, X } from "lucide-vue-next";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { api } from "../lib/api";
import { followFriendNews, friendNews } from "../lib/friend-news";
import { resumeSaves } from "../lib/background-saves";
import { loadMe, me } from "../lib/me-store";
import { markRewardsSeen, rewardNames } from "../lib/rewards";
import { drawerSwipeAction, type SwipePoint } from "../lib/drawer-swipe";
import { useTouchScrollLock } from "../lib/touch-scroll-lock";
import { navigationStep } from "../lib/navigation";
import { t } from "../lib/i18n";
import {
  decideAutoSwitch,
  dismissOffer,
  isStandalone,
  markSwitchNoticeShown,
  offerDismissed,
  pushPermission,
  pushSupported,
  subscribeThisDevice,
  switchNoticeShown,
} from "../lib/push";
import { type FirstStepId, hideFirstSteps, installOfferDue, openSteps, returnToFirstSteps } from "../lib/first-steps";
import { hideLevelOffer, levelOffered } from "../lib/level-offer";
import { shouldOfferGuide } from "../lib/install-guide";
import { inviteTokenIn } from "../lib/invite-link";
import {
  answerInstallOffer,
  applyUpdate,
  currentGuideKind,
  installOfferAnswered,
  offline,
  openInstallGuide,
  promptInstall,
  readGuideOffer,
  registerServiceWorker,
  updateReady,
} from "../lib/pwa-runtime";
import { ownMonster, restoreOwnMonster } from "../lib/own-monster";
import { showTabIcon } from "../lib/monster-icon";
import { toast } from "../lib/toast";
import { loadSettings, reminders, restoreSettings, settings } from "../lib/settings-store";
import { restoreTriedOut } from "../lib/tried-out";
import type { PageName } from "../lib/types";
import { flushOutbox } from "../lib/outbox";
import { pathStageIn } from "../lib/path-stage";
import { modeOfPage, practiceStep } from "../lib/practice-log";
import { askForSignInSheet, endSecondWayOffer, secondWayOffer } from "../lib/second-way";
import { topStripNews } from "../lib/top-strip";
import { welcomeUrl } from "../lib/return-path";
import { dockHeight } from "../lib/mobile-dock";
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
import { featureAccess, planRowIn, plansFor, showPlansFor } from "../lib/paid-features";
import PathBar from "./PathBar.vue";
import PathView from "./PathView.vue";
import PlanView from "./PlanView.vue";
import PromoView from "./PromoView.vue";
import ReportSheet from "./ReportSheet.vue";
import ReviewView from "./ReviewView.vue";
import SettingsView from "./SettingsView.vue";
import { captureEarlyInput, rememberTitle } from "../lib/early-input";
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
import SlopeView from "./SlopeView.vue";
import SnakeView from "./SnakeView.vue";
import WordAskView from "./WordAskView.vue";
import WordPickerView from "./WordPickerView.vue";
import WelcomeView from "./WelcomeView.vue";
import UserMenu from "./UserMenu.vue";
import SidebarTip from "./SidebarTip.vue";
import { useSidebar } from "../lib/use-sidebar";

const props = defineProps<{ page: PageName }>();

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

const PAGE_PATH: Record<PageName, string> = {
  translate: "/translate/",
  dictionary: "/dictionary/",
  review: "/review/",
  progress: "/progress/",
  settings: "/settings/",
  welcome: "/welcome/",
  plan: "/plan/",
  learn: "/learn/",
  games: "/learn/games/",
  mentor: "/learn/mentor/",
  rules: "/learn/rules/",
  grammar: "/learn/grammar/",
  expressions: "/learn/expressions/",
  memes: "/learn/memes/",
  pick: "/learn/pick/",
  videos: "/learn/videos/",
  articles: "/learn/articles/",
  talk: "/learn/talk/",
  lesson: "/learn/lesson/",
  mistakes: "/learn/mistakes/",
  snake: "/learn/snake/",
  feed: "/learn/feed/",
  explain: "/learn/explain/",
  run: "/learn/run/",
  lock: "/learn/lock/",
  slope: "/learn/slope/",
  kids: "/learn/kids/",
  ask: "/dictionary/ask/",
  extension: "/extension/",
  promo: "/promo/",
  monster: "/monster/",
  friends: "/friends/",
  friend: "/friends/profile/",
  words: "/friends/words/",
  path: "/path/",
};
// Message keys: a tab title in English sat next to a page in the learner's language.
const PAGE_TITLE: Record<PageName, string> = {
  translate: "web.nav.translate",
  dictionary: "web.nav.dictionary",
  review: "web.nav.review",
  progress: "web.nav.progress",
  settings: "web.nav.settings",
  welcome: "web.welcome.title",
  plan: "web.plan.title",
  learn: "web.nav.learn",
  games: "web.learn.hub.group.play",
  mentor: "web.learn.mentor",
  rules: "web.learn.hub.rules.title",
  grammar: "web.learn.grammar",
  expressions: "web.learn.expressions",
  memes: "web.learn.hub.memes.title",
  pick: "web.learn.pick",
  videos: "web.learn.videos",
  articles: "web.learn.articles",
  talk: "web.talk.title",
  lesson: "web.lesson.title",
  mistakes: "web.mistakes.title",
  snake: "web.snake.title",
  feed: "web.feed.title",
  explain: "web.explain.title",
  run: "web.run.title",
  lock: "web.lock.title",
  slope: "web.slope.title",
  kids: "web.kids.title",
  ask: "web.nav.dictionary",
  extension: "web.extension.title",
  promo: "web.promo.title",
  monster: "web.monster.title",
  friends: "web.friends.title",
  friend: "web.friends.profile",
  words: "web.friends.title",
  path: "web.learn.hub.path.title",
};

function setTitle(target: PageName): void {
  document.title = `${t(PAGE_TITLE[target])} — Polyglot Monster`;
}

// Each page is its own Astro document; switching views in place keeps the menu from re-rendering on every click.
const page = ref<PageName>(props.page);
// The key of the view: the same page under another address (the Dictionary tab while a word is picked for a friend)
// starts anew, while Back held inside a kids lesson, which keeps the address, does not restart it.
const addressNow = (): string => window.location.pathname + window.location.search;
const address = ref(addressNow());
const content = computed(() => views[page.value]);
// Opened by its address, or closed in the admin panel while the page stood open. Not before the server has answered.
const closedPage = computed(() => {
  const id = page.value;
  return me.value && isGroupedFeatureId(id) && featureAccess(id) !== "ok" ? id : null;
});
// Which stage of the Path this page was opened for: it stands in the address, so a reload and Back keep it.
// Until the account has arrived too: a bar that came later would push the page down.
const pathStage = computed(() => (!me.value || featureAccess("path") === "ok" ? pathStageIn(new URL(address.value, window.location.origin).search) : null));
const onboarding = computed(() => page.value === "welcome");

function show(target: PageName): void {
  page.value = target;
  address.value = addressNow();
  setTitle(target);
  drawerOpen.value = false;
}

function navigate(target: PageName): void {
  if (navigationStep(target, page.value, window.location.search) === "top") {
    drawerOpen.value = false;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
    return;
  }
  window.history.pushState({ page: target }, "", PAGE_PATH[target]);
  show(target);
}

/** To an address with more in it than the page: the next stage of the Path. */
function follow(href: string): void {
  window.history.pushState(null, "", href);
  onPopState();
  window.scrollTo({ top: 0 });
  // What was pressed is gone or says something else now.
  document.querySelector("main")?.focus({ preventScroll: true });
}

function onPopState(): void {
  const target = (Object.keys(PAGE_PATH) as PageName[]).find((name) => PAGE_PATH[name] === window.location.pathname);
  if (target) show(target);
  else window.location.reload();
}
// Before the first render replaces the static fallback, which may already hold typed text.
captureEarlyInput();
restoreOwnMonster();
restoreTriedOut();
watch(ownMonster, showTabIcon, { immediate: true });
const ready = ref(false);
const drawerOpen = ref(false);
useTouchScrollLock(drawerOpen);
const { collapsed, dragging, toggle: toggleSidebar, startDrag } = useSidebar();

onMounted(async () => {
  // A 401 here redirects to the login page inside the api client; any other failure still renders the shell in English.
  // A repeat visit renders from the cached settings at once; the server's copy then refreshes them.
  if (await restoreSettings()) {
    ready.value = true;
    void loadSettings().catch(() => undefined);
  } else {
    await loadSettings().catch(() => undefined);
  }
  // A learner who never finished the bot's onboarding gets the same first steps here.
  if (props.page !== "welcome") {
    const learner = await loadMe();
    if (learner) resumeSaves(learner.id);
    if (learner && !learner.onboarded) {
      window.location.replace(welcomeUrl(window.location.pathname, window.location.search));
      return;
    }
  }
  ready.value = true;
  setTitle(page.value);
  const askedFor = planRowIn(window.location.search);
  if (askedFor) {
    // Out of the address first, or a reload would open the plans again.
    window.history.replaceState(window.history.state, "", window.location.pathname);
    showPlansFor(askedFor);
  }
  void registerServiceWorker();
  // What an earlier visit could not send.
  void flushOutbox();
  void autoSwitchToApp();
});

let unfollow: (() => void) | undefined;
// Before the page asks for anything itself, so no change falls between its answer and the first stamp.
onMounted(() => {
  if (props.page !== "welcome") unfollow = followFriendNews();
});
onBeforeUnmount(() => unfollow?.());

const pushOffer = ref(false);
const pushSwitched = ref(false);

// An installed app takes over reminders the learner already gets in Telegram.
async function autoSwitchToApp(): Promise<void> {
  const notif = reminders.value;
  if (!notif) return;
  const action = decideAutoSwitch({
    standalone: isStandalone(),
    supported: pushSupported(),
    pushAvailable: notif.pushPublicKey !== null,
    notificationsEnabled: notif.enabled,
    channel: notif.channel,
    permission: pushPermission(),
    dismissed: offerDismissed(),
  });
  if (action === "subscribe") await switchToApp();
  else if (action === "offer") pushOffer.value = true;
}

async function switchToApp(): Promise<void> {
  const key = settings.value?.notifications.pushPublicKey;
  if (!key) return;
  // One automatic switch per device: a later return to Telegram must stick.
  dismissOffer();
  const subscribed = await subscribeThisDevice(key, true).catch(() => false);
  if (subscribed && settings.value?.notifications.channel === "web" && !switchNoticeShown()) {
    markSwitchNoticeShown();
    pushSwitched.value = true;
  }
}

// The permission prompt must come from this tap: iOS ignores it otherwise.
async function acceptPushOffer(): Promise<void> {
  pushOffer.value = false;
  await switchToApp();
}

function declinePushOffer(): void {
  pushOffer.value = false;
  dismissOffer();
}

// Read once per visit: a "Not now" from another tab waits for the next visit, not this one.
const guideOffer = readGuideOffer();
const guideKind = computed(() => (ready.value ? currentGuideKind() : "none"));
const installOffer = computed(
  () =>
    installOfferDue.value &&
    !installOfferAnswered.value &&
    shouldOfferGuide({ kind: guideKind.value, onboarding: onboarding.value, offer: guideOffer, now: Date.now() }),
);

// On the start page and among friends, where a friend's link leads; never above the word that link brings.
const stepsLeft = computed(() => {
  const here = page.value === "translate" || (page.value === "friends" && !inviteTokenIn(window.location.pathname + window.location.search));
  return here ? openSteps.value : [];
});

const stepOpen = ref<FirstStepId | null>(null);

function startStep(id: FirstStepId): void {
  stepOpen.value = id;
  // The page of words says it by being opened; the sheet has to.
  if (id === "pick") practiceStep("pick", "opened");
}

const newRewards = computed(() => me.value?.newRewards ?? []);
const stripNews = computed(() =>
  topStripNews({ page: page.value, rewards: newRewards.value.length > 0, secondWay: secondWayOffer.value, installOffer: installOffer.value }),
);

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

// Each page's title, for the next visit's loader (switches happen in place, so watch the page too).
watch([ready, page], ([isReady]) => {
  if (isReady) void nextTick(rememberTitle);
});

watch([ready, page], ([isReady, current]) => {
  const mode = modeOfPage(current);
  if (isReady && mode) practiceStep(mode, "opened");
});

function openSecondWay(): void {
  endSecondWayOffer();
  askForSignInSheet();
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
  window.addEventListener("online", flushOutbox);
});

onBeforeUnmount(() => {
  window.removeEventListener("touchstart", onTouchStart);
  window.removeEventListener("touchend", onTouchEnd);
  window.removeEventListener("popstate", onPopState);
  window.removeEventListener("online", flushOutbox);
});
</script>
