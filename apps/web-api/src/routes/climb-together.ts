import {
  climbToken,
  climbWith,
  declineClimb,
  FEATURE_KEYS,
  friendsToAsk,
  listCompanions,
  logEvent,
  MAX_COMPANIONS,
  shareInvite,
} from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";
import { newToken } from "./friends.js";
import { hasFeature } from "./learn-shared.js";

const idParams = z.object({ id: z.coerce.number().int().positive().max(2_147_483_647) });
const answerBody = z.object({ yes: z.boolean() });

/** The Ascent with friends: who goes along, who may be asked, and a link for someone who is not a friend yet. */
export function climbTogetherRoutes(app: FastifyInstance, services: WebServices): void {
  const companions = async (userId: number) => ({ companions: await listCompanions(services, userId, new Date()) });

  /** A friend who does not have the Ascent could not answer. */
  async function mayClimb(userId: number): Promise<boolean> {
    const user = await services.userRepository.findById(userId);
    return user !== null && hasFeature(services, user, FEATURE_KEYS.path);
  }

  app.get("/api/path/together", async (request) => companions(request.learner.id));

  app.get("/api/path/together/friends", async (request) => {
    const friends = await friendsToAsk(services, request.learner.id);
    const open = await Promise.all(friends.map(({ id }) => mayClimb(id)));
    return { friends: friends.filter((_, index) => open[index]) };
  });

  app.put("/api/path/together/:id", async (request, reply) => {
    const params = idParams.safeParse(request.params);
    const body = answerBody.safeParse(request.body);
    if (!params.success || !body.success) return reply.status(400).send({ code: "bad_request" });
    const [userId, friendId] = [request.learner.id, params.data.id];
    if (!body.data.yes) {
      await declineClimb(services, userId, friendId);
      return companions(userId);
    }
    const outcome = (await mayClimb(friendId)) ? await climbWith(services, userId, friendId) : "unknown";
    if (outcome === "unknown") return reply.status(404).send({ code: "not_found" });
    if (outcome === "full") return reply.status(409).send({ code: "full", limit: MAX_COMPANIONS });
    logEvent("path.together", { userId, outcome });
    return companions(userId);
  });

  app.delete("/api/path/together/:id", async (request, reply) => {
    const params = idParams.safeParse(request.params);
    if (!params.success) return reply.status(400).send({ code: "bad_request" });
    await services.climbCompanionRepository.forget(request.learner.id, params.data.id);
    return companions(request.learner.id);
  });

  app.post("/api/path/together/link", async (request) => ({
    token: climbToken(await shareInvite(services.friendRepository, request.learner.id, newToken(), new Date(), true)),
  }));
}
