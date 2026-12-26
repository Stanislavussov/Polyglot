import { type Access, createAccess } from "./access";
import { type Account, createAccount } from "./account";
import { type AccountData, createAccountData } from "./account-data";
import { type Appearance, createAppearance } from "./appearance";
import { type ClimbTogether, createClimbTogether } from "./climb-together";
import { createDayPlace, type DayPlace } from "./day-place";
import type { Connection, Updates } from "./device-ports";
import { createFirstSteps, type FirstSteps } from "./first-steps";
import { createFreshness, type Freshness } from "./freshness";
import { createFriendNews, type FriendNews } from "./friend-news";
import { createGameSwitches, type GameSwitches } from "./game-switches";
import { createInstall, type Install } from "./install";
import { createLanguage, type Language } from "./language";
import { createLearner, type Learner } from "./learner";
import { createLevelTests, type LevelTests } from "./level-test";
import { createLikes, type Likes } from "./likes";
import { createMicrophone, type Microphone } from "./microphone";
import { createOffers, type Offers } from "./offers";
import { createOutbox, type Outbox } from "./outbox";
import { createOwnMonster, type OwnMonster } from "./own-monster";
import type { Ports, Release } from "./ports";
import { createPractice, type Practice } from "./practice";
import { createPushes, type Pushes } from "./pushes";
import { createQueue, type Queue } from "./queue";
import { createTypedTopic, type TypedTopic } from "./reminders-form";
import { createReport, type Report } from "./report";
import { createSecondWay, type SecondWay } from "./second-way";
import { createSettings, type SettingsScreen } from "./settings";
import { createSharing, type Sharing } from "./sharing";
import { once } from "./store";
import { createStudyWay, type StudyWay } from "./study-way";
import { createToasts, type Toasts } from "./toasts";
import { createTriedOut, type TriedOut } from "./tried-out";
import { createWordSaves, type WordSaves } from "./word-saves";

/** One of each for the whole app, whoever asks. */
interface Shared {
  readonly language: Language;
  readonly learner: Learner;
  readonly settings: SettingsScreen;
  readonly access: Access;
  readonly freshness: Freshness;
  readonly friendNews: FriendNews;
  readonly release: Release;
  readonly updates: Updates;
  readonly connection: Connection;
  readonly outbox: Outbox;
  readonly practice: Practice;
  readonly toasts: Toasts;
  readonly offers: Offers;
  readonly sharing: Sharing;
  readonly triedOut: TriedOut;
  readonly ownMonster: OwnMonster;
  readonly microphone: Microphone;
  readonly wordSaves: WordSaves;
  readonly studyWay: StudyWay;
  readonly climbTogether: ClimbTogether;
  readonly firstSteps: FirstSteps;
  readonly dayPlace: DayPlace;
  /** The changes of the learner's plans: see `PlansPorts`. */
  readonly planQueue: Queue;
  readonly levelTests: LevelTests;
  readonly appearance: Appearance;
  readonly gameSwitches: GameSwitches;
  readonly likes: Likes;
  readonly account: Account;
  readonly accountData: AccountData;
  readonly install: Install;
  readonly pushes: Pushes;
  readonly report: Report;
  readonly secondWay: SecondWay;
  readonly typedTopic: TypedTopic;
}

/** What a screen may ask for: it names the few things it needs, and gets them here. */
export type Services = Ports & Shared;

/** An app makes one from its own ports. */
export interface Client extends Shared {
  /**
   * A new screen, given all it asks for: `client.open(createReview, options)`. The screen is named by whoever draws it, so
   * a page loads the logic of its own screens only.
   */
  open: <Options extends unknown[], Screen>(
    create: (services: Services, ...options: Options) => Screen,
    ...options: Options
  ) => Screen;
}

/** Nothing is made before it is asked for, so a test gives only the ports it needs. */
export function createClient(ports: Ports): Client {
  const outbox = once(() => createOutbox(ports));
  const practice = once(() => createPractice({ outbox: outbox(), ids: ports.ids }));
  const toasts = once(createToasts);
  const offers = once(createOffers);
  const triedOut = once(() => createTriedOut(ports));
  const ownMonster = once(() => createOwnMonster(ports));
  const language = once(() => createLanguage(ports));
  const sharing = once(() => createSharing({ ...ports, language: language(), toasts: toasts() }));
  const settings = once(() => createSettings({ ...ports, language: language() }));
  const learner = once(() =>
    createLearner({
      api: ports.api,
      serverPlan: ports.serverPlan,
      ownMonster: ownMonster(),
      triedOut: triedOut(),
    }),
  );
  const access = once(() => createAccess({ learner: learner(), triedOut: triedOut() }));
  const microphone = once(() => createMicrophone(ports));
  const wordSaves = once(() =>
    createWordSaves({ ...ports, learner: learner(), language: language(), toasts: toasts() }),
  );
  const studyWay = once(() =>
    createStudyWay({ ...ports, access: access(), learner: learner(), language: language(), toasts: toasts() }),
  );
  const climbTogether = once(() =>
    createClimbTogether({ ...ports, learner: learner(), language: language(), toasts: toasts() }),
  );
  const firstSteps = once(() => createFirstSteps({ ...ports, learner: learner(), settings: settings() }));
  const dayPlace = once(() => createDayPlace(ports));
  const planQueue = once(createQueue);
  const levelTests = once(() => createLevelTests(ports));
  const gameSwitches = once(() => createGameSwitches(ports));
  const likes = once(() => createLikes({ ...ports, language: language(), toasts: toasts() }));
  const appearance = once(() => createAppearance(ports));
  const freshness = once(() => createFreshness(ports));
  const friendNews = once(() => createFriendNews({ ...ports, learner: learner() }));
  const account = once(() =>
    createAccount({
      ...ports,
      outbox: outbox(),
      accountData: accountData(),
      pushes: pushes(),
    }),
  );
  const accountData = once(() => createAccountData(ports));
  const install = once(() =>
    createInstall({ ...ports, firstSteps: firstSteps(), language: language(), toasts: toasts() }),
  );
  const pushes = once(() => createPushes({ ...ports, settings: settings() }));
  const report = once(() => createReport({ ...ports, language: language(), toasts: toasts() }));
  const secondWay = once(() => createSecondWay(ports));
  const typedTopic = once(createTypedTopic);

  const shared: Shared = {
    get language() {
      return language();
    },
    get learner() {
      return learner();
    },
    get settings() {
      return settings();
    },
    get access() {
      return access();
    },
    get freshness() {
      return freshness();
    },
    get friendNews() {
      return friendNews();
    },
    get release() {
      return ports.release;
    },
    get updates() {
      return ports.updates;
    },
    get connection() {
      return ports.connection;
    },
    get outbox() {
      return outbox();
    },
    get practice() {
      return practice();
    },
    get toasts() {
      return toasts();
    },
    get offers() {
      return offers();
    },
    get sharing() {
      return sharing();
    },
    get triedOut() {
      return triedOut();
    },
    get ownMonster() {
      return ownMonster();
    },
    get microphone() {
      return microphone();
    },
    get wordSaves() {
      return wordSaves();
    },
    get studyWay() {
      return studyWay();
    },
    get climbTogether() {
      return climbTogether();
    },
    get firstSteps() {
      return firstSteps();
    },
    get dayPlace() {
      return dayPlace();
    },
    get planQueue() {
      return planQueue();
    },
    get levelTests() {
      return levelTests();
    },
    get appearance() {
      return appearance();
    },
    get gameSwitches() {
      return gameSwitches();
    },
    get likes() {
      return likes();
    },
    get account() {
      return account();
    },
    get accountData() {
      return accountData();
    },
    get install() {
      return install();
    },
    get pushes() {
      return pushes();
    },
    get report() {
      return report();
    },
    get secondWay() {
      return secondWay();
    },
    get typedTopic() {
      return typedTopic();
    },
  };
  // The ports stand behind the shared things, not copied beside them: a copy would make all of them at once.
  const services: Services = Object.setPrototypeOf(
    Object.defineProperties({}, Object.getOwnPropertyDescriptors(shared)),
    ports,
  );
  return Object.defineProperties(
    { open: (create, ...options) => create(services, ...options) } as Client,
    Object.getOwnPropertyDescriptors(shared),
  );
}
