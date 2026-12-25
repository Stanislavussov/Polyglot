import {
  isUnlimitedRole,
  LESSON_PARTS,
  localDayKey,
  saveLesson,
  saveReturn,
  type TrackLearner,
  trackHome,
  trackLanguages,
  trackLesson,
  trackReturn,
  trackTopic,
  type User,
} from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";
import { learnerSettings, learnerZone } from "./learn-shared.js";

const id = z.string().regex(/^[a-z]{2}\.[a-z]+\.[a-z0-9-]+(\/\d{1,2})?$/);
const query = z.object({ lang: z.string().max(8).optional(), id: id.optional() });
// A lesson has some ten exercises and an answer is a sentence at most.
const answers = z.record(z.string().max(20), z.string().max(300)).refine((given) => Object.keys(given).length <= 40);
const lessonBody = z.object({ id, part: z.number().int().min(1).max(LESSON_PARTS), answers });
const returnBody = z.object({
  topicId: id,
  step: z.number().int().min(0).max(3),
  dueOn: z.string().max(10).nullable(),
  answers,
  claimed: z.array(z.string().max(20)).max(10).default([]),
});

/** "Grammar" (Task 102): lessons on topics written beforehand. `/api/grammar-check` is another thing, the check of a text. */
export function rulesRoutes(app: FastifyInstance, services: WebServices, now: () => Date = () => new Date()): void {
  /** Null: the language asked for is not one of theirs, or none of theirs has lessons yet. */
  async function learnerOf(user: User, rawQuery: unknown, wanted?: string) {
    const { settings, lang: uiLang } = await learnerSettings(services, user);
    // What no native reader has confirmed is for those who try things out.
    const seesUnread = isUnlimitedRole(user.audienceGroup);
    const languages = await trackLanguages(services, settings?.learningLangs ?? [], seesUnread);
    const lang = languages.find((code) => code === wanted) ?? (wanted ? undefined : languages[0]);
    const day = localDayKey(learnerZone(settings?.timezone, rawQuery), now());
    const learner: TrackLearner | null = lang ? { userId: user.id, lang, uiLang, day, seesUnread } : null;
    return { languages, learner };
  }

  app.get("/api/rules", async (request, reply) => {
    const asked = query.safeParse(request.query);
    if (!asked.success) return reply.status(400).send({ code: "invalid_request" });
    const { languages, learner } = await learnerOf(request.learner, request.query, asked.data.lang);
    return { languages, lang: learner?.lang ?? null, ...(learner ? await trackHome(services, learner) : {}) };
  });

  const read = (path: string, find: (learner: TrackLearner, asked: string | undefined) => Promise<object | null>) =>
    app.get(path, async (request, reply) => {
      const asked = query.safeParse(request.query);
      if (!asked.success) return reply.status(400).send({ code: "invalid_request" });
      const lang = asked.data.id?.slice(0, 2) ?? asked.data.lang;
      const { learner } = await learnerOf(request.learner, request.query, lang);
      const found = learner && (await find(learner, asked.data.id));
      return found ?? reply.status(404).send({ code: "not_found" });
    });
  read("/api/rules/topic", async (learner, asked) => (asked ? trackTopic(services, learner, asked) : null));
  read("/api/rules/lesson", async (learner, asked) => (asked ? trackLesson(services, learner, asked) : null));
  read("/api/rules/return", (learner, asked) => trackReturn(services, learner, asked));

  // POST: the page sends both through its outbox, which only posts.
  app.post("/api/rules/lesson", async (request, reply) => {
    const body = lessonBody.safeParse(request.body);
    if (!body.success) return reply.status(400).send({ code: "invalid_request" });
    const { learner } = await learnerOf(request.learner, request.query, body.data.id.slice(0, 2));
    const saved =
      learner &&
      (await saveLesson(
        services,
        { ...learner, plan: request.learner.subscriptionPlan },
        { lessonId: body.data.id, part: body.data.part, answers: body.data.answers },
      ));
    return saved ?? reply.status(404).send({ code: "not_found" });
  });

  app.post("/api/rules/return", async (request, reply) => {
    const body = returnBody.safeParse(request.body);
    if (!body.success) return reply.status(400).send({ code: "invalid_request" });
    const { learner } = await learnerOf(request.learner, request.query, body.data.topicId.slice(0, 2));
    const saved = learner && (await saveReturn(services, learner, body.data));
    return saved ?? reply.status(404).send({ code: "not_found" });
  });
}
