import {
  dictionaryPeople,
  dictionaryTeam,
  inviteToDictionary,
  joinDictionary,
  logEvent,
  removeFromDictionary,
  syncSharedDictionary,
} from "@polyglot/core";
import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";

const id = z.coerce.number().int().positive().max(2_147_483_647);
const dictionaryParams = z.object({ dictionaryId: id });
const personParams = z.object({ dictionaryId: id, personId: id });
const inviteBody = z.object({ friendId: id });
const answerParams = z.object({ sharedId: id });
const answerBody = z.object({ accept: z.boolean() });

/** The words reach the other members after the answer; true when the shared dictionary has no room for them. */
export async function shareNewWords(services: WebServices, dictionaryId: number): Promise<boolean> {
  const sync = await syncSharedDictionary(services, dictionaryId);
  sync?.delivered.catch((error: unknown) => {
    logEvent("shared_dictionary.delivery_failed", { dictionaryId, reason: String(error) }, "warn");
  });
  return sync?.full ?? false;
}

export function sharedDictionaryRoutes(app: FastifyInstance, services: WebServices): void {
  const badRequest = (reply: FastifyReply) => reply.status(400).send({ code: "bad_request" });
  const notFound = (reply: FastifyReply) => reply.status(404).send({ code: "not_found" });

  async function peopleAndTeam(userId: number, dictionaryId: number) {
    const people = await dictionaryPeople(services, userId, dictionaryId);
    return people && { ...people, team: await dictionaryTeam(services, dictionaryId) };
  }

  app.get("/api/dictionaries/:dictionaryId/people", async (request, reply) => {
    const params = dictionaryParams.safeParse(request.params);
    if (!params.success) return badRequest(reply);
    return (await peopleAndTeam(request.learner.id, params.data.dictionaryId)) ?? notFound(reply);
  });

  app.post("/api/dictionaries/:dictionaryId/people", async (request, reply) => {
    const params = dictionaryParams.safeParse(request.params);
    const body = inviteBody.safeParse(request.body);
    if (!params.success || !body.success) return badRequest(reply);
    const { dictionaryId } = params.data;
    const outcome = await inviteToDictionary(services, request.learner.id, dictionaryId, body.data.friendId);
    if (outcome === "not_found") return notFound(reply);
    if (outcome !== "invited") return reply.status(409).send({ code: outcome });
    logEvent("shared_dictionary.invited", { dictionaryId });
    // The words that are in it already: the invitation tells how many there are.
    await shareNewWords(services, dictionaryId);
    return peopleAndTeam(request.learner.id, dictionaryId);
  });

  app.delete("/api/dictionaries/:dictionaryId/people/:personId", async (request, reply) => {
    const params = personParams.safeParse(request.params);
    if (!params.success) return badRequest(reply);
    const { dictionaryId, personId } = params.data;
    if (!(await removeFromDictionary(services, request.learner.id, dictionaryId, personId))) return notFound(reply);
    logEvent("shared_dictionary.person_removed", { dictionaryId });
    return peopleAndTeam(request.learner.id, dictionaryId);
  });

  app.get("/api/dictionary-invitations", async (request) => ({
    items: await services.sharedDictionaryRepository.invitations(request.learner.id),
  }));

  app.post("/api/dictionary-invitations/:sharedId", async (request, reply) => {
    const params = answerParams.safeParse(request.params);
    const body = answerBody.safeParse(request.body);
    if (!params.success || !body.success) return badRequest(reply);
    const { sharedId } = params.data;
    const userId = request.learner.id;
    if (!body.data.accept) {
      const invitations = await services.sharedDictionaryRepository.invitations(userId);
      // Only an invitation can be declined: a member who sent this would lose the link to their dictionary.
      if (invitations.some((invitation) => invitation.sharedId === sharedId)) {
        await services.sharedDictionaryRepository.removePerson(sharedId, userId);
      }
      return { dictionaryId: null };
    }
    const outcome = await joinDictionary(services, userId, sharedId);
    if (outcome.status === "gone") return notFound(reply);
    if (outcome.status === "too_many") return reply.status(409).send({ code: "too_many" });
    logEvent("shared_dictionary.joined", { dictionaryId: outcome.dictionaryId });
    await shareNewWords(services, outcome.dictionaryId);
    return { dictionaryId: outcome.dictionaryId };
  });
}
