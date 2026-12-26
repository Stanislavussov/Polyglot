import type { RewardId } from "@polyglot/core/rewards";
import type { Progress, Rewards } from "../lib/types";
import type { Api } from "./api";
import type { Language } from "./language";
import type { Learner } from "./learner";
import { createStore, type Store } from "./store";

/** What was done so far. The figures are an extra: without them the page still says what to do. */
export interface DoneSoFar extends Store<{ progress: Progress | null; failed: boolean }> {
  load: () => Promise<void>;
}

export function createDoneSoFar({ api }: { api: Pick<Api, "progress"> }): DoneSoFar {
  const { get, set, subscribe } = createStore<ReturnType<DoneSoFar["get"]>>({ progress: null, failed: false });
  return {
    get,
    subscribe,
    async load() {
      try {
        set({ progress: await api.progress() });
      } catch {
        set({ failed: true });
      }
    },
  };
}

/** The strip about new rewards goes away at once; if the server misses this, it shows again on the next visit. */
export function markRewardsSeen(ports: {
  api: Pick<Api, "rewardsSeen">;
  learner: Pick<Learner, "get" | "change">;
}): void {
  const { api, learner } = ports;
  const { me } = learner.get();
  if (!me?.newRewards?.length) return;
  learner.change({ ...me, newRewards: [] });
  void api.rewardsSeen().catch(() => undefined);
}

export interface RewardsScreen extends Store<{ rewards: Rewards | null; failed: boolean }> {
  /** Also the retry. */
  load: () => Promise<void>;
}

export function createRewards(
  ports: { api: Pick<Api, "rewards"> } & Parameters<typeof markRewardsSeen>[0],
): RewardsScreen {
  const { get, set, subscribe } = createStore<ReturnType<RewardsScreen["get"]>>({ rewards: null, failed: false });
  return {
    get,
    subscribe,
    async load() {
      set({ failed: false });
      try {
        set({ rewards: await ports.api.rewards() });
        markRewardsSeen(ports);
      } catch {
        set({ failed: true });
      }
    },
  };
}

export const rewardNames = (t: Language["t"], rewards: readonly RewardId[]): string =>
  rewards.map((reward) => t(`web.rewards.item.${reward}`)).join(", ");
