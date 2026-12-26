import { type BannerId, bannerFor, type InvitationId, isInvitation, isResting, type Seen, seenAt } from "../lib/banner";
import { inviteTokenIn } from "../lib/invite-link";
import type { PageName } from "../lib/types";
import type { Connection, Updates } from "./device-ports";
import type { FirstSteps } from "./first-steps";
import type { Install } from "./install";
import { keep, readKept } from "./kept";
import type { Learner } from "./learner";
import type { DeviceStorage } from "./ports";
import type { Pushes } from "./pushes";
import type { SecondWay } from "./second-way";
import { createStore, type Store } from "./store";

const SEEN_KEY = "web.banner.seen";
/** Read by the inline script in BaseLayout. */
const HEIGHT_KEY = "bannerHeight:";

type SeenBefore = Partial<Record<InvitationId, Seen>>;

/** The one place above a page that asks for attention. `turn`: the invitation this visit has shown already. */
export interface Banner extends Store<{ turn: InvitationId | null }> {
  /** What stands there now. `address`: of the page, with its query. */
  on: (page: PageName, address: string) => BannerId | null;
  invitationOn: (page: PageName, address: string) => InvitationId | null;
  /** It is on the screen. */
  shown: (id: InvitationId) => void;
  /** The room the loading page keeps on the next visit to this address, so that nothing moves when the app takes over. */
  keepHeight: (pathname: string, height: number, line: boolean) => void;
}

export function createBanner(ports: {
  connection: Pick<Connection, "get">;
  firstSteps: Pick<FirstSteps, "levelOffered" | "open">;
  install: Pick<Install, "offered">;
  learner: Pick<Learner, "get">;
  pushes: Pick<Pushes, "get">;
  secondWay: Pick<SecondWay, "get">;
  storage: DeviceStorage;
  updates: Pick<Updates, "get">;
}): Banner {
  const { connection, firstSteps, install, learner, pushes, secondWay, storage, updates } = ports;
  const { get, set, subscribe } = createStore<ReturnType<Banner["get"]>>({ turn: null });
  const seenBefore = () => readKept<SeenBefore>(storage, SEEN_KEY) ?? {};

  // Read once a visit: the third day's own visit must not end with the invitation gone.
  const seen = seenBefore();
  const resting = { route: isResting(seen.route, Date.now()), install: isResting(seen.install, Date.now()) };

  function on(page: PageName, address: string): BannerId | null {
    const steps = firstSteps.open().length > 0;
    return bannerFor({
      page,
      turn: get().turn,
      due: {
        offline: connection.get().offline,
        update: updates.get().ready,
        switched: pushes.get().switched,
        reward: (learner.get().me?.newRewards ?? []).length > 0,
        push: pushes.get().offered,
        "second-way": secondWay.get().offered,
        // Never above the word a friend's link brings.
        steps: steps && !inviteTokenIn(address),
        // How to study is one of the first steps: while they are open, it is not asked twice.
        route: firstSteps.levelOffered() && !steps && !resting.route,
        install: install.offered({ onboarding: false }) && !resting.install,
      },
    });
  }

  return {
    get,
    subscribe,
    on,
    invitationOn(page, address) {
      const id = on(page, address);
      return isInvitation(id) ? id : null;
    },
    shown(id) {
      set({ turn: id });
      const now = seenBefore();
      keep(storage, SEEN_KEY, { ...now, [id]: seenAt(now[id], Date.now()) });
    },
    keepHeight: (pathname, height, line) => keep(storage, HEIGHT_KEY + pathname, { height, line }),
  };
}
