import {
  hasPlacementTest,
  type PlacementStep,
  placementOpensAt,
  placementOptions,
  placementSummary,
  type SupportedLang,
  takePlacement,
} from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";
import { learnerSettings } from "./learn-shared.js";

const levelBody = z.object({ lang: z.string().max(8), answers: z.string().max(32) });

function toStep(step: PlacementStep, lang: SupportedLang) {
  if (step.status === "done") return { status: step.status, ...placementSummary(step.range, lang) };
  if (step.status === "wait") return { status: step.status, until: step.until.toISOString() };
  // Which option is right stays here.
  const questions = step.questions.map((question) => ({
    id: question.id,
    sentence: question.sentence,
    options: placementOptions(question),
  }));
  return { status: step.status, questions };
}

/** "Path" (Task 100): for now the level test and what it found, by language. */
export function pathRoutes(app: FastifyInstance, services: WebServices, now: () => Date = () => new Date()): void {
  app.get("/api/path", async (request) => {
    const user = request.learner;
    const [{ settings, lang }, results] = await Promise.all([
      learnerSettings(services, user),
      services.placementRepository.latest(user.id),
    ]);
    const at = now();
    const languages = (settings?.learningLangs ?? []).filter(hasPlacementTest).map((code) => {
      const last = results.find((result) => result.lang === code);
      return {
        lang: code,
        level: last ? placementSummary(last, lang) : null,
        opensAt: placementOpensAt(last, user, at)?.toISOString() ?? null,
      };
    });
    return { languages };
  });

  app.post("/api/path/level", async (request, reply) => {
    const body = levelBody.safeParse(request.body);
    if (!body.success) return reply.status(400).send({ code: "invalid_request" });
    const user = request.learner;
    const { settings, lang } = await learnerSettings(services, user);
    if (!settings?.learningLangs?.includes(body.data.lang)) return reply.status(400).send({ code: "invalid_request" });
    const step = await takePlacement(services.placementRepository, { learner: user, ...body.data, now: now() });
    return step ? toStep(step, lang) : reply.status(400).send({ code: "invalid_request" });
  });
}
