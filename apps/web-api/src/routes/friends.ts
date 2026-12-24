import { randomBytes } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import {
  answerFriend,
  askFriend,
  listFriends,
  logEvent,
  openFriendCard,
  openLink,
  removeFriend,
  shareInvite,
  takeLink,
} from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";

const askBody = z.object({ nickname: z.string().max(100) });
const answerBody = z.object({ accept: z.boolean() });
const inviteBody = z.object({ token: z.string().min(1).max(64) });
const idParams = z.object({ id: z.coerce.number().int().positive().max(2_147_483_647) });
// The answer tells whether a name exists, so nobody may ask it for a whole list of names.
const perMinute = { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } };
// 22 characters: the sign-in link through the bot carries the whole address, and Telegram allows 64 for it.
export const newToken = () => randomBytes(16).toString("base64url");
/** Waiting longer for the friend's languages is worse than the word without them: Save asks for them again. */
const MAX_TRANSLATION_WAIT_MS = 6000;

export function friendRoutes(app: FastifyInstance, services: WebServices): void {
  const friends = services.friendRepository;
  const list = async (userId: number) => {
    const [people, unseen] = await Promise.all([
      listFriends(friends, userId),
      services.sharedWordRepository.countUnseen(userId),
    ]);
    return { items: people.map((person) => ({ ...person, newWords: unseen.get(person.id) ?? 0 })) };
  };

  app.get("/api/friends", async (request) => list(request.learner.id));

  // Every open page asks this all the time: no database (see the session guard), and no line in the log for each.
  app.get("/api/friends/news", { logLevel: "warn" }, async (request) => ({
    stamp: services.friendNews.stampOf(request.learnerId),
  }));

  app.get("/api/friends/:id", async (request, reply) => {
    const params = idParams.safeParse(request.params);
    if (!params.success) return reply.status(400).send({ code: "bad_request" });
    const card = await openFriendCard(services, request.learner.id, params.data.id);
    if (!card) return reply.status(404).send({ code: "not_found" });
    // Progress switched off for everybody is not shown through a friend either.
    return (await services.settings.getMotivationConfig()).enabled ? card : { ...card, progress: null };
  });

  app.post("/api/friends", perMinute, async (request, reply) => {
    const parsed = askBody.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "bad_request" });
    const outcome = await askFriend(friends, request.learner.id, parsed.data.nickname);
    return { outcome, ...(await list(request.learner.id)) };
  });

  app.post("/api/friends/:id/answer", async (request, reply) => {
    const params = idParams.safeParse(request.params);
    const body = answerBody.safeParse(request.body);
    if (!params.success || !body.success) return reply.status(400).send({ code: "bad_request" });
    await answerFriend(friends, request.learner.id, params.data.id, body.data.accept);
    return list(request.learner.id);
  });

  app.delete("/api/friends/:id", async (request, reply) => {
    const params = idParams.safeParse(request.params);
    if (!params.success) return reply.status(400).send({ code: "bad_request" });
    await removeFriend(friends, request.learner.id, params.data.id);
    return list(request.learner.id);
  });

  app.post("/api/friends/invite", async (request) => ({
    token: await shareInvite(friends, request.learner.id, newToken(), new Date()),
  }));

  app.post("/api/friends/invite/open", perMinute, async (request, reply) => {
    const parsed = inviteBody.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "bad_request" });
    return openLink(services, request.learner.id, parsed.data.token, new Date());
  });

  app.post("/api/friends/invite/accept", perMinute, async (request, reply) => {
    const parsed = inviteBody.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "bad_request" });
    const { answer, taken } = await takeLink(services, request.learner.id, parsed.data.token, new Date());
    if (taken) {
      logEvent("shared_word.taken", { wordId: taken.wordId });
      const translated = taken.translated.catch((error: unknown) => {
        logEvent("shared_word.translate_failed", { wordId: taken.wordId, reason: String(error) }, "warn");
      });
      await Promise.race([translated, setTimeout(MAX_TRANSLATION_WAIT_MS, undefined, { ref: false })]);
    }
    return answer;
  });
}
