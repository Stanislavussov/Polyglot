import {
  checkProgress,
  cleanTopics,
  errorFields,
  hasPlacementTest,
  isLearningTopicId,
  learningPlans,
  localDayKey,
  logEvent,
  PATH_MINUTES,
  PATH_STEP_IDS,
  type PlacementStep,
  placementOpensAt,
  placementOptions,
  placementSummary,
  resolveDefaultAIModel,
  type SupportedLang,
  takePlacement,
  type User,
} from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";
import { learnerSettings, learnerZone } from "./learn-shared.js";

const levelBody = z.object({ lang: z.string().max(8), answers: z.string().max(32) });

const choiceBody = z.object({ on: z.boolean() });

/** Longer lists and words are cut to what is kept, not refused: the page cuts them by the same rule. */
const topicsBody = z.object({ topics: z.array(z.string().max(500)).max(50) });

const checkupBody = z.object({ lang: z.string().max(8) });
const checkupAnswerBody = checkupBody.extend({ day: z.string().max(10), answer: z.enum(["ok", "kept"]) });

const planBody = z.object({
  lang: z.string().max(8),
  minutes: z
    .number()
    .refine((value) => (PATH_MINUTES as readonly number[]).includes(value))
    .optional(),
  /** Every step ticked, of all levels: the whole list, so two quick taps cannot undo each other. */
  steps: z
    .array(z.string().refine((id) => PATH_STEP_IDS.includes(id)))
    .max(PATH_STEP_IDS.length)
    .optional(),
  practicedToday: z.boolean().optional(),
  started: z.boolean().optional(),
});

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

/** "Path" (Task 100): the level of each language, and the plan that follows from it. */
export function pathRoutes(app: FastifyInstance, services: WebServices, now: () => Date = () => new Date()): void {
  async function pathOf(user: User, query: unknown) {
    const at = now();
    const { settings, lang } = await learnerSettings(services, user);
    const zone = learnerZone(settings?.timezone, query);
    const [results, plans] = await Promise.all([
      services.placementRepository.latest(user.id),
      learningPlans(services, user.id, zone, at),
    ]);
    const languages = (settings?.learningLangs ?? []).filter(hasPlacementTest).map((code) => {
      const last = results.find((result) => result.lang === code);
      return {
        lang: code,
        level: last ? placementSummary(last, lang) : null,
        opensAt: placementOpensAt(last, user, at)?.toISOString() ?? null,
        plan: plans.get(code) ?? null,
      };
    });
    return { languages };
  }

  app.get("/api/path", async (request) => pathOf(request.learner, request.query));

  app.put("/api/path", async (request, reply) => {
    const body = planBody.safeParse(request.body);
    if (!body.success) return reply.status(400).send({ code: "invalid_request" });
    const user = request.learner;
    const { lang, practicedToday, started, ...patch } = body.data;
    const { settings } = await learnerSettings(services, user);
    if (!settings?.learningLangs?.includes(lang)) return reply.status(400).send({ code: "invalid_request" });
    const day = localDayKey(learnerZone(settings.timezone, request.query), now());
    await services.learningPathRepository.save(user.id, lang, {
      ...patch,
      ...(practicedToday === undefined ? {} : { practicedOn: practicedToday ? day : null }),
      ...(started === undefined ? {} : { startedOn: started ? day : null }),
    });
    return pathOf(user, request.query);
  });

  // The page asks once the plan says it is time (`checkupDue`): no timer looks through the learners.
  app.post("/api/path/checkup", async (request, reply) => {
    const body = checkupBody.safeParse(request.body);
    if (!body.success) return reply.status(400).send({ code: "invalid_request" });
    const user = request.learner;
    const { settings, lang: written } = await learnerSettings(services, user);
    try {
      const made = await checkProgress(services, user.id, body.data.lang, {
        written,
        timezone: learnerZone(settings?.timezone, request.query),
        now: now(),
        model: await resolveDefaultAIModel(services.settings, user.subscriptionPlan),
      });
      logEvent("path.checkup", { userId: user.id, lang: body.data.lang, made });
    } catch (err) {
      // The plan is whole without it, so the page is not told of a failure; the next try is tomorrow.
      logEvent("path.checkup_failed", { userId: user.id, ...errorFields(err) }, "error");
    }
    return reply.status(204).send();
  });

  app.put("/api/path/checkup", async (request, reply) => {
    const body = checkupAnswerBody.safeParse(request.body);
    if (!body.success) return reply.status(400).send({ code: "invalid_request" });
    const user = request.learner;
    const { lang, day, answer } = body.data;
    await services.learningPathRepository.updateCheckup(user.id, lang, day, { answer });
    logEvent("path.checkup_answered", { userId: user.id, answer });
    return pathOf(user, request.query);
  });

  app.put("/api/path/choice", async (request, reply) => {
    const body = choiceBody.safeParse(request.body);
    if (!body.success) return reply.status(400).send({ code: "invalid_request" });
    await services.userRepository.setLearnsByPath(request.learner.id, body.data.on);
    logEvent("path.chosen", { userId: request.learner.id, on: body.data.on });
    return reply.status(204).send();
  });

  app.put("/api/path/topics", async (request, reply) => {
    const body = topicsBody.safeParse(request.body);
    if (!body.success) return reply.status(400).send({ code: "invalid_request" });
    const topics = cleanTopics(body.data.topics);
    await services.userRepository.setLearningTopics(request.learner.id, topics);
    // Only the ready ones by name: the learner's own words are theirs.
    logEvent("path.topics_chosen", {
      userId: request.learner.id,
      topics: topics.filter(isLearningTopicId),
      own: topics.filter((topic) => !isLearningTopicId(topic)).length,
    });
    return reply.status(204).send();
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
