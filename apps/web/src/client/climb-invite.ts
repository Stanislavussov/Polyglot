import { inviteLink } from "../lib/invite-link";
import type { LearnerProfile } from "../lib/types";
import type { Api } from "./api";
import type { ClimbTogether } from "./climb-together";
import type { Pages } from "./ports";
import { createStore, type Store } from "./store";

type Friend = LearnerProfile & { id: number };

export interface ClimbInviteState {
  /** Null until they are here. */
  friends: readonly Friend[] | null;
  failed: boolean;
  asked: ReadonlySet<number>;
  link: string | null;
  /** Text key. */
  linkFailed: string | null;
}

/** Whom the learner may call to climb together, and a link for those who are not among their friends. */
export interface ClimbInvite extends Store<ClimbInviteState> {
  open: () => void;
  ask: (friend: Friend) => Promise<void>;
}

const FRESH: ClimbInviteState = { friends: null, failed: false, asked: new Set(), link: null, linkFailed: null };

export function createClimbInvite({
  api,
  climbTogether,
  pages,
}: {
  api: Pick<Api, "climbLink" | "friendsToClimb">;
  climbTogether: Pick<ClimbTogether, "ask">;
  pages: Pick<Pages, "origin">;
}): ClimbInvite {
  const { get, set, subscribe } = createStore(FRESH);
  return {
    get,
    subscribe,
    // The link is made before a button is pressed: Safari opens the share sheet only straight from the tap.
    open() {
      set(FRESH);
      void api.friendsToClimb().then(
        ({ friends }) => set({ friends }),
        () => set({ failed: true }),
      );
      void api.climbLink().then(
        ({ token }) => set({ link: inviteLink(pages.origin(), token) }),
        () => set({ linkFailed: "web.common.error" }),
      );
    },
    async ask(friend) {
      if (get().asked.has(friend.id)) return;
      set({ asked: new Set(get().asked).add(friend.id) });
      if (await climbTogether.ask(friend)) return;
      const asked = new Set(get().asked);
      asked.delete(friend.id);
      set({ asked });
    },
  };
}
