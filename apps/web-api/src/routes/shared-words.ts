import {
  isReaction,
  logEvent,
  openWordHistory,
  reactToWord,
  saveSharedWord,
  sendWord,
  shareWordLink,
  type WordToShare,
  wordOfEntry,
} from "@polyglot/core";
import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";
import { ownedLiveEntry } from "./dictionary.js";
import { newToken } from "./friends.js";
import { verifySaveToken } from "./save-token.js";

const id = z.coerce.number().int().positive().max(2_147_483_647);
const friendParams = z.object({ id });
const wordParams = z.object({ id, wordId: id });
const pageQuery = z.object({ before: id.optional() });
/** A saved word by its entry, a card not saved yet by its signed token: the text never comes from the browser. */
const sendBody = z.union([z.object({ entryId: id }), z.object({ saveToken: z.string().min(1).max(100_000) })]);
const reactionBody = z.object({ reaction: z.string().max(32).refine(isReaction).nullable() });

const total = (byFriend: Map<number, number>) => [...byFriend.values()].reduce((sum, count) => sum + count, 0);

async function countWordNews({ sharedWordRepository }: WebServices, userId: number) {
  const [words, reactions] = await Promise.all([
    sharedWordRepository.countUnseen(userId),
    sharedWordRepository.countUnseenReactions(userId),
  ]);
  return {
    /** Words friends sent that this learner has not seen. */
    newWords: total(words),
    /** Friends' reactions to this learner's words, not seen yet. */
    newReactions: total(reactions),
  };
}

/** The numbers on the menu. Every open page asks for them after each piece of news, so they stay cheap. */
export async function friendCounts(services: WebServices, userId: number) {
  const [friendRequests, wordNews, dictionaryInvites, climbAsks, rewards] = await Promise.all([
    services.friendRepository.countIncoming(userId),
    countWordNews(services, userId),
    services.sharedDictionaryRepository.invitations(userId),
    services.climbCompanionRepository.countAsks(userId),
    services.rewardRepository.earned(userId),
  ]);
  return {
    /** People who wait for this learner's yes. */
    friendRequests,
    ...wordNews,
    /** Shared dictionaries that wait for this learner's yes. */
    dictionaryInvites: dictionaryInvites.length,
    /** Friends who ask to climb together. */
    climbAsks,
    /** Rewards the learner has not been told about: a friend's word can earn them too. */
    newRewards: rewards.filter(({ seen }) => !seen).map(({ reward }) => reward),
  };
}

export function sharedWordRoutes(app: FastifyInstance, services: WebServices, saveSecret: string): void {
  const badRequest = (reply: FastifyReply) => reply.status(400).send({ code: "bad_request" });
  const notFound = (reply: FastifyReply) => reply.status(404).send({ code: "not_found" });

  async function wordToShare(userId: number, body: z.infer<typeof sendBody>): Promise<WordToShare | null> {
    if ("saveToken" in body) {
      const card = verifySaveToken(saveSecret, body.saveToken);
      if (card?.userId !== userId) return null;
      return {
        original: card.output.original,
        sourceLang: card.output.sourceLang,
        inputType: card.inputType,
        emoji: card.output.emoji ?? null,
        translations: Object.entries(card.output.translations).map(([lang, { text }]) => ({ lang, text })),
      };
    }
    const entry = await ownedLiveEntry(services, userId, body.entryId);
    return entry && wordOfEntry(entry, services.languageCache);
  }

  app.get("/api/friends/counts", async (request) => friendCounts(services, request.learner.id));

  app.get("/api/friends/:id/words", async (request, reply) => {
    const params = friendParams.safeParse(request.params);
    const query = pageQuery.safeParse(request.query);
    if (!params.success || !query.success) return badRequest(reply);
    return (
      (await openWordHistory(services, request.learner.id, params.data.id, query.data.before ?? null)) ??
      notFound(reply)
    );
  });

  app.post("/api/friends/:id/words", async (request, reply) => {
    const params = friendParams.safeParse(request.params);
    const body = sendBody.safeParse(request.body);
    if (!params.success || !body.success) return badRequest(reply);
    const word = await wordToShare(request.learner.id, body.data);
    if (!word) return notFound(reply);
    const outcome = await sendWord(services, request.learner.id, params.data.id, word, new Date());
    if (outcome.status === "not_friends") return notFound(reply);
    if (outcome.status === "too_many") return reply.status(429).send({ code: "too_many_words" });
    outcome.translated.catch((error: unknown) => {
      logEvent("shared_word.translate_failed", { wordId: outcome.word.id, reason: String(error) }, "warn");
    });
    logEvent("shared_word.sent", { wordId: outcome.word.id, sourceLang: word.sourceLang });
    return reply.status(201).send(outcome.word);
  });

  /** The same word for someone who is not a friend yet: the link brings it and makes them friends. */
  app.post("/api/friends/invite/word", async (request, reply) => {
    const body = sendBody.safeParse(request.body);
    if (!body.success) return badRequest(reply);
    const word = await wordToShare(request.learner.id, body.data);
    if (!word) return notFound(reply);
    const link = await shareWordLink(services, request.learner.id, word, newToken(), new Date());
    if (!link) return reply.status(429).send({ code: "too_many_words" });
    logEvent("shared_word.link_made", { sourceLang: word.sourceLang });
    return link;
  });

  app.post("/api/friends/:id/words/seen", async (request, reply) => {
    const params = friendParams.safeParse(request.params);
    if (!params.success) return badRequest(reply);
    await services.sharedWordRepository.markSeen(request.learner.id, params.data.id);
    return countWordNews(services, request.learner.id);
  });

  app.patch("/api/friends/:id/words/:wordId", async (request, reply) => {
    const params = wordParams.safeParse(request.params);
    const body = reactionBody.safeParse(request.body);
    if (!params.success || !body.success) return badRequest(reply);
    const { id: friendId, wordId } = params.data;
    if (!(await reactToWord(services, request.learner.id, friendId, wordId, body.data.reaction))) {
      return notFound(reply);
    }
    return reply.status(204).send();
  });

  app.post("/api/friends/:id/words/:wordId/save", async (request, reply) => {
    const params = wordParams.safeParse(request.params);
    if (!params.success) return badRequest(reply);
    const outcome = await saveSharedWord(services, request.learner, params.data.id, params.data.wordId);
    if (outcome.status === "not_found") return notFound(reply);
    if (outcome.status === "not_ready") return reply.status(503).send({ code: "not_ready" });
    logEvent("shared_word.saved", { wordId: params.data.wordId, entryId: outcome.entryId });
    return { entryId: outcome.entryId };
  });
}
