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
      <SiteBanner :page="page" :address="address" @navigate="navigate" @start="startStep" />
      <!-- Phones: room under the page for the quick buttons. A flex column that fills the screen, so a chat page can
           set its question box at the foot of the screen even when the conversation is short. -->
      <div
        class="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 pb-[calc(var(--dock-h)+var(--bar-room,0px)+1.5rem)] pt-6 sm:px-6 md:px-8 md:py-10"
        :style="{ '--dock-h': `${dockHeight + pathBarHeight}px`, '--bar-gap': pathBarHeight ? '0.5rem' : undefined }"
      >
        <LockedPage v-if="closedPage" :id="closedPage" :title="t(pageTitle(page))" />
        <component :is="content" v-else :key="`${address}#${visit}`" />
        <PathBar v-if="(pathStage && !isGamesPage(page)) || ((!me || followsPath) && isGuided(page))" :stage="pathStage" :page="page" @go="follow" />
      </div>
    </main>
    <MobileDock v-if="!onboarding" :page="page" @navigate="navigate" />
    <InstallGuide />
    <FirstStepSheet :step="stepOpen === 'reminders' ? null : stepOpen" @close="stepOpen = null" />
    <NotificationSheet :open="stepOpen === 'reminders'" @close="stepOpen = null" @close-auto-focus="returnToFirstSteps" />
    <ShareWordSheet />
    <WordHelp />
    <ReportSheet />
    <PaidFeatureSheet :feature="plansFor" @close="plansFor = null" />
  </div>
  <AppToast />
</template>

<script setup lang="ts">
import { isGroupedFeatureId } from "@polyglot/core/paid-features";
import { DialogClose, DialogContent, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from "reka-ui";
import { Menu, PanelLeft, X } from "lucide-vue-next";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { api } from "../lib/api";
import { followFriendNews, friendNews } from "../lib/friend-news";
import { resumeSaves } from "../lib/background-saves";
import { loadMe, me } from "../lib/me-store";
import { drawerSwipeAction, type SwipePoint } from "../lib/drawer-swipe";
import { useTouchScrollLock } from "../lib/touch-scroll-lock";
import { arrive, openAddress } from "../lib/came-from";
import { navigationStep } from "../lib/navigation";
import { PAGE_PATH, pageAt } from "../lib/pages";
import { t } from "../lib/i18n";
import { type FirstStepId, returnToFirstSteps } from "../lib/first-steps";
import { registerServiceWorker } from "../lib/pwa-runtime";
import { ownMonster, restoreOwnMonster } from "../lib/own-monster";
import { showTabIcon } from "../lib/monster-icon";
import { loadSettings, restoreSettings } from "../lib/settings-store";
import { restoreTriedOut } from "../lib/tried-out";
import type { PageName } from "../lib/types";
import { flushOutbox } from "../lib/outbox";
import { followsPath, hasPlan, pageTitle, pathTitle } from "../lib/path-choice";
import { isGamesPage } from "../lib/learn-modes";
import { isGuided, pathStageIn } from "../lib/path-stage";
import { modeOfPage, practiceStep } from "../lib/practice-log";
import { welcomeUrl } from "../lib/return-path";
import { dockHeight, pathBarHeight } from "../lib/mobile-dock";
import FirstStepSheet from "./FirstStepSheet.vue";
import ConnectExtensionView from "./ConnectExtensionView.vue";
import DictionaryView from "./DictionaryView.vue";
import ExpressionsView from "./ExpressionsView.vue";
import GrammarCheckView from "./GrammarCheckView.vue";
import HomeLink from "./HomeLink.vue";
import GamesView from "./GamesView.vue";
import LearnView from "./LearnView.vue";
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
import { featureAccess, needsPlan, planRowIn, plansFor, showPlansFor } from "../lib/paid-features";
import PathBar from "./PathBar.vue";
import PathHistoryView from "./PathHistoryView.vue";
import PathView from "./PathView.vue";
import ProgressView from "./ProgressView.vue";
import PlanView from "./PlanView.vue";
import PromoView from "./PromoView.vue";
import ReportSheet from "./ReportSheet.vue";
import ReviewView from "./ReviewView.vue";
import SettingsView from "./SettingsView.vue";
import { captureEarlyInput, rememberTitle } from "../lib/early-input";
import AppToast from "./AppToast.vue";
import InstallGuide from "./InstallGuide.vue";
import ShareWordSheet from "./ShareWordSheet.vue";
import ShellSkeleton from "./ShellSkeleton.vue";
import SiteBanner from "./SiteBanner.vue";
import TestAccountBar from "./TestAccountBar.vue";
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
import WordHelp from "./WordHelp.vue";
import { useSidebar } from "../lib/use-sidebar";

const props = defineProps<{ page: PageName }>();

const views = {
  translate: TranslateView,
  dictionary: DictionaryView,
  review: ReviewView,
  progress: ProgressView,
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
  pathHistory: PathHistoryView,
} as const;

function setTitle(target: PageName): void {
  document.title = `${t(pageTitle(target))} — Polyglot Monster`;
}
// What the plan is called is known with the account, which may come after the page.
watch(pathTitle, () => ready.value && setTitle(page.value));

// Each page is its own Astro document; switching views in place keeps the menu from re-rendering on every click.
const page = ref<PageName>(props.page);
// The key of the view: the same page under another address (the Dictionary tab while a word is picked for a friend)
// starts anew, while Back held inside a kids lesson, which keeps the address, does not restart it.
const addressNow = (): string => window.location.pathname + window.location.search;
const address = ref(addressNow());
/** Goes up when the menu opens the view anew under the key it already has: a page moves on inside itself without telling. */
const visit = ref(0);
const content = computed(() => views[page.value]);
// Opened by its address, or closed in the admin panel while the page stood open. Not before the server has answered.
const closedPage = computed(() => {
  // Two features lead to the plan's page: either opens it, and where neither does, the one that can be bought is named.
  if (page.value === "path" || page.value === "pathHistory") {
    if (!me.value || hasPlan.value) return null;
    return needsPlan("shortRoute") ? "shortRoute" : "path";
  }
  const id = page.value;
  return me.value && isGroupedFeatureId(id) && featureAccess(id) !== "ok" ? id : null;
});
// Which stage of the Path this page was opened for: it stands in the address, so a reload and Back keep it.
// Until the account has arrived too: a bar that came later would push the page down.
const pathStage = computed(() => (!me.value || followsPath.value ? pathStageIn(new URL(address.value, window.location.origin).search) : null));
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
});

let unfollow: (() => void) | undefined;
// Before the page asks for anything itself, so no change falls between its answer and the first stamp.
onMounted(() => {
  if (props.page !== "welcome") unfollow = followFriendNews();
});
onBeforeUnmount(() => unfollow?.());

const stepOpen = ref<FirstStepId | null>(null);

function startStep(id: FirstStepId): void {
  stepOpen.value = id;
  // The page of words says it by being opened; the sheet has to.
  if (id === "pick") practiceStep("pick", "opened");
}

// Each page's title, for the next visit's loader (switches happen in place, so watch the page too).
watch([ready, page], ([isReady]) => {
  if (isReady) void nextTick(rememberTitle);
});

watch([ready, page], ([isReady, current]) => {
  const mode = modeOfPage(current);
  if (isReady && mode) practiceStep(mode, "opened");
});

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
