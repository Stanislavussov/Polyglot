import type { Api } from "./api";
import type { Learner } from "./learner";
import { createNewsStream } from "./news-stream";
import type { FriendStream, Presence } from "./ports";

export interface FriendNews {
  /** Friend requests, unseen words and reactions, invitations to a dictionary or a climb: all of them wait on the Friends page. */
  count: () => number;
  /** Something between friends has changed, so ask again. */
  subscribe: (listener: () => void) => () => void;
  /** Connects the signed-in learner's page; returns how to end it. */
  follow: () => () => void;
}

export function createFriendNews(ports: {
  api: Pick<Api, "friendCounts">;
  friendStream: FriendStream;
  presence: Presence;
  learner: Learner;
}): FriendNews {
  const { api, friendStream, presence, learner } = ports;
  const listeners = new Set<() => void>();
  const stream = createNewsStream(friendStream.open, async () => {
    // First the numbers on the menu: a page that then marks its words as seen has the last say about them.
    const counts = await api.friendCounts();
    const { me } = learner.get();
    if (me) learner.change({ ...me, ...counts });
    for (const listener of [...listeners]) listener();
  });
  // Only a page on the screen is connected: the server writes in Telegram to those who are not (web-api's `friend-reminder.ts`).
  const connect = (here: boolean) => (here ? stream.start() : stream.stop());

  return {
    count() {
      const { me } = learner.get();
      return (
        (me?.friendRequests ?? 0) +
        (me?.newWords ?? 0) +
        (me?.newReactions ?? 0) +
        (me?.dictionaryInvites ?? 0) +
        (me?.climbAsks ?? 0)
      );
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    follow() {
      connect(presence.here());
      const end = presence.follow(connect);
      return () => {
        end();
        stream.stop();
      };
    },
  };
}
