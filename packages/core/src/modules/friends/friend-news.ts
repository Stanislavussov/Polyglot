import type { ClimbCompanionRepository } from "../../ports/climb-companion.repository.js";
import type { FriendRepository, Friendship } from "../../ports/friend.repository.js";
import type { FriendNewsPort } from "../../ports/friend-news.port.js";
import type { RewardRepository } from "../../ports/reward.repository.js";
import type { SharedDictionaryRepository } from "../../ports/shared-dictionary.repository.js";
import type { SharedWordRepository } from "../../ports/shared-word.repository.js";
import { friendStateFor } from "./service.js";

interface SocialRepositories {
  friendRepository: FriendRepository;
  sharedWordRepository: SharedWordRepository;
  sharedDictionaryRepository: SharedDictionaryRepository;
  rewardRepository: RewardRepository;
  climbCompanionRepository: ClimbCompanionRepository;
}

/**
 * Reports every write that changes what a friend sees. Wrapping the repositories covers each route that writes,
 * including ones not written yet.
 */
export function withFriendNews(repositories: SocialRepositories, news: FriendNewsPort): SocialRepositories {
  const {
    friendRepository,
    sharedWordRepository,
    sharedDictionaryRepository,
    rewardRepository,
    climbCompanionRepository,
  } = repositories;

  return {
    friendRepository: {
      ...friendRepository,
      async change(userId, otherId, decide) {
        let before: Friendship | null = null;
        let after: Friendship | null = null;
        await friendRepository.change(userId, otherId, (current, unanswered) => {
          before = current;
          after = decide(current, unanswered);
          return after;
        });
        for (const id of [userId, otherId]) {
          // Only what they can see: news of a declined request would announce the "no" we keep quiet.
          if (friendStateFor(id, before) !== friendStateFor(id, after)) news.changed(id);
        }
      },
    },
    sharedWordRepository: {
      ...sharedWordRepository,
      async send(senderId, receiverId, word, limit) {
        const sent = await sharedWordRepository.send(senderId, receiverId, word, limit);
        if (sent) news.changed(receiverId);
        return sent;
      },
      async takeFromLink(linkId, senderId, receiverId, word) {
        const taken = await sharedWordRepository.takeFromLink(linkId, senderId, receiverId, word);
        news.changed(senderId);
        return taken;
      },
      async setTranslations(id, translations) {
        const word = await sharedWordRepository.setTranslations(id, translations);
        if (word) news.changed(word.receiverId);
        return word;
      },
      async setReaction(id, reaction) {
        const word = await sharedWordRepository.setReaction(id, reaction);
        if (word) news.changed(word.senderId);
        return word;
      },
    },
    sharedDictionaryRepository: {
      ...sharedDictionaryRepository,
      async invite(sharedId, userId, maxPeople) {
        const invited = await sharedDictionaryRepository.invite(sharedId, userId, maxPeople);
        if (invited) news.changed(userId);
        return invited;
      },
      async join(sharedId, userId, dictionaryId) {
        const joined = await sharedDictionaryRepository.join(sharedId, userId, dictionaryId);
        if (joined) {
          for (const person of await sharedDictionaryRepository.people(sharedId)) {
            if (person.userId !== userId) news.changed(person.userId);
          }
        }
        return joined;
      },
      async removePerson(sharedId, userId) {
        await sharedDictionaryRepository.removePerson(sharedId, userId);
        news.changed(userId);
      },
    },
    rewardRepository: {
      ...rewardRepository,
      // A friend's word can complete the days of the whole team.
      async grant(userId, rewards) {
        const fresh = await rewardRepository.grant(userId, rewards);
        if (fresh.length > 0) news.changed(userId);
        return fresh;
      },
    },
    climbCompanionRepository: {
      ...climbCompanionRepository,
      async answer(userId, friendId, yes) {
        await climbCompanionRepository.answer(userId, friendId, yes);
        // A no is kept quiet here too.
        if (yes) news.changed(friendId);
      },
      async forget(userId, friendId) {
        await climbCompanionRepository.forget(userId, friendId);
        news.changed(friendId);
      },
    },
  };
}
