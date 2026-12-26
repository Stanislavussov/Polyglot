import { type GroupedFeatureId, isGroupedFeatureId } from "@polyglot/core/paid-features";
import type { PracticeMode } from "@polyglot/core/practice";
import type { RewardId } from "@polyglot/core/rewards";
import { isGamesPage, isLearnPage } from "../lib/learn-modes";
import { type DayStage, isGuided, pathStageIn } from "../lib/path-stage";
import { type TopStripNews, topStripNews } from "../lib/top-strip";
import type { PageName } from "../lib/types";
import type { Access } from "./access";
import type { Connection, Updates } from "./device-ports";
import type { FirstStep, FirstStepId, FirstSteps } from "./first-steps";
import type { FriendNews } from "./friend-news";
import type { Install } from "./install";
import type { Learner } from "./learner";
import type { Outbox } from "./outbox";
import type { OwnMonster } from "./own-monster";
import type { Practice } from "./practice";
import type { Pushes } from "./pushes";
import type { SecondWay } from "./second-way";
import type { SettingsScreen } from "./settings";
import { createStore, type Store } from "./store";
import type { StudyWay } from "./study-way";
import type { TriedOut } from "./tried-out";
import type { WordSaves } from "./word-saves";

export function modeOfPage(page: PageName): PracticeMode | null {
  if (page === "review") return "cards";
  return isLearnPage(page) && page !== "learn" && page !== "games" ? (page as PracticeMode) : null;
}

/** What stands around every page: which page it is, and where it is opened, is the app's own business. */
export interface Shell extends Store<{ ready: boolean }> {
  /**
   * Ready as soon as it is known in which language to speak. False: a learner who never finished the bot's onboarding
   * gets the same first steps here, before any page.
   */
  open: (page: PageName) => Promise<boolean>;
  /** The page on screen: opening a mode is where its practice begins. */
  shows: (page: PageName) => void;
  /** Opened by its address, or closed in the admin panel while the page stood open. Not before the server has answered. */
  closed: (page: PageName) => GroupedFeatureId | null;
  /** The bar that leads through the day, and the stage the page was opened for; null: no bar. */
  pathBar: (page: PageName, search: string) => { stage: DayStage | null } | null;
  strip: (page: PageName) => TopStripNews;
  newRewards: () => readonly RewardId[];
  /** On the start page and among friends, where a friend's link leads; never above the word that link brings. */
  stepsLeft: (page: PageName, invited: boolean) => readonly FirstStep[];
  levelOffered: (page: PageName) => boolean;
  startStep: (step: FirstStepId) => void;
  /** The invitation's button is the choice itself, so the page opens on what comes after it. */
  setOut: () => void;
  stop: () => void;
}

export function createShell(ports: {
  access: Pick<Access, "of">;
  connection: Pick<Connection, "onReturn">;
  firstSteps: Pick<FirstSteps, "levelOffered" | "open">;
  friendNews: Pick<FriendNews, "follow">;
  install: Pick<Install, "offered">;
  learner: Pick<Learner, "get" | "load">;
  outbox: Pick<Outbox, "flush">;
  ownMonster: Pick<OwnMonster, "restore">;
  practice: Pick<Practice, "step">;
  pushes: Pick<Pushes, "autoSwitch">;
  secondWay: Pick<SecondWay, "get">;
  settings: Pick<SettingsScreen, "load" | "restore">;
  studyWay: Pick<StudyWay, "choosePath" | "followsPath">;
  triedOut: Pick<TriedOut, "restore">;
  updates: Pick<Updates, "watch">;
  wordSaves: Pick<WordSaves, "resume">;
}): Shell {
  const { access, firstSteps, install, learner, outbox, practice, secondWay, settings, studyWay } = ports;
  const { get, set, subscribe } = createStore({ ready: false });
  // Before the first picture, so that a repeat visit does not begin with somebody else's.
  ports.ownMonster.restore();
  ports.triedOut.restore();
  const ends = [ports.connection.onReturn(() => void outbox.flush())];

  const newRewards = () => learner.get().me?.newRewards ?? [];
  const stepsLeft = (page: PageName, invited: boolean) =>
    page === "translate" || (page === "friends" && !invited) ? firstSteps.open() : [];

  return {
    get,
    subscribe,
    newRewards,
    stepsLeft,
    async open(page) {
      // Before the page asks for anything itself, so no change falls between its answer and the first stamp.
      if (page !== "welcome") ends.push(ports.friendNews.follow());
      // A repeat visit starts from the settings kept here at once; the server's copy then refreshes them. A lost session
      // leads to signing in by itself; any other failure still shows the pages, in English.
      if (await settings.restore()) {
        set({ ready: true });
        void settings.load().catch(() => undefined);
      } else await settings.load().catch(() => undefined);
      if (page !== "welcome") {
        const me = await learner.load();
        if (me) ports.wordSaves.resume(me.id);
        if (me && !me.onboarded) return false;
      }
      set({ ready: true });
      void ports.updates.watch();
      // What an earlier visit could not send.
      void outbox.flush();
      void ports.pushes.autoSwitch();
      return true;
    },
    shows(page) {
      const mode = modeOfPage(page);
      if (mode) practice.step(mode, "opened");
    },
    closed: (page) => (learner.get().me && isGroupedFeatureId(page) && access.of(page) !== "ok" ? page : null),
    pathBar(page, search) {
      // Until the account has arrived too: a bar that came later would push the page down.
      const guided = !learner.get().me || studyWay.followsPath();
      // The stage stands in the address, so a reload and Back keep it.
      const stage = guided ? pathStageIn(search) : null;
      return (stage && !isGamesPage(page)) || (guided && isGuided(page)) ? { stage } : null;
    },
    strip: (page) =>
      topStripNews({
        page,
        rewards: newRewards().length > 0,
        secondWay: secondWay.get().offered,
        installOffer: get().ready && install.offered({ onboarding: page === "welcome" }),
      }),
    // One invitation at a time: the first steps come first.
    levelOffered: (page) => page === "translate" && stepsLeft(page, false).length === 0 && firstSteps.levelOffered(),
    startStep(step) {
      // The page of words says it by being opened; the sheet has to.
      if (step === "pick") practice.step("pick", "opened");
    },
    setOut() {
      if (!learner.get().me?.learnsByPath) void studyWay.choosePath(true);
    },
    stop() {
      for (const end of ends) end();
    },
  };
}
