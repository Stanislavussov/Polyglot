import { PRACTICE_MODES, PRACTICE_STEPS, practiceEvent } from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";
import { sentAt } from "./sent-at.js";

const stepSchema = z.object({ mode: z.enum(PRACTICE_MODES), step: z.enum(PRACTICE_STEPS), at: sentAt });

/** The funnel of every game and mode. Awaited, unlike other product events: the browser keeps a step until it is written. */
export function practiceRoutes(app: FastifyInstance, services: WebServices): void {
  app.post("/api/practice/steps", async (request, reply) => {
    const body = stepSchema.safeParse(request.body);
    if (!body.success) return reply.status(400).send({ code: "invalid_step" });
    const { mode, step, at } = body.data;
    // Nothing about a child is stored with an account (@docs/decisions/2026-12-23-kids-mode.md): only that it was played.
    const who = mode === "kids" ? {} : { userId: request.learner.id, plan: request.learner.subscriptionPlan };
    await services.productEventRepository.record({ ...who, event: practiceEvent(step), context: mode, at });
    return reply.status(204).send();
  });
}
