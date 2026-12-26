import { type Access, createAccess } from "./access";
import { createFreshness, type Freshness } from "./freshness";
import { createFriendNews, type FriendNews } from "./friend-news";
import { createLanguage, type Language } from "./language";
import { createLearner, type Learner } from "./learner";
import { createOutbox, type Outbox } from "./outbox";
import { createOwnMonster, type OwnMonster } from "./own-monster";
import type { Ports, Release } from "./ports";
import { createPractice, type Practice } from "./practice";
import { createReview, type Review, type ReviewOptions } from "./review";
import { createSettings, type SettingsScreen } from "./settings";
import { once } from "./store";
import { createToasts, type Toasts } from "./toasts";
import { createTriedOut, type TriedOut } from "./tried-out";

/** An app makes one from its own ports, and its components ask it for what they draw. */
export interface Client {
  // One of each for the whole app, whoever asks.
  readonly language: Language;
  readonly learner: Learner;
  readonly settings: SettingsScreen;
  readonly access: Access;
  readonly freshness: Freshness;
  readonly friendNews: FriendNews;
  readonly release: Release;
  readonly outbox: Outbox;
  readonly practice: Practice;
  readonly toasts: Toasts;
  readonly triedOut: TriedOut;
  readonly ownMonster: OwnMonster;
  // A new one each time the screen opens.
  review: (options?: ReviewOptions) => Review;
}

/** Nothing is made before it is asked for, so a page pays for its own screen only, and a test gives only the ports it needs. */
export function createClient(ports: Ports): Client {
  const outbox = once(() => createOutbox(ports));
  const practice = once(() => createPractice({ outbox: outbox(), ids: ports.ids }));
  const toasts = once(createToasts);
  const triedOut = once(() => createTriedOut(ports));
  const ownMonster = once(() => createOwnMonster(ports));
  const language = once(() => createLanguage(ports));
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
  const freshness = once(() => createFreshness(ports));
  const friendNews = once(() => createFriendNews({ ...ports, learner: learner() }));

  return {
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
    get outbox() {
      return outbox();
    },
    get practice() {
      return practice();
    },
    get toasts() {
      return toasts();
    },
    get triedOut() {
      return triedOut();
    },
    get ownMonster() {
      return ownMonster();
    },
    review: (options) => createReview({ ...ports, practice: practice() }, options),
  };
}
