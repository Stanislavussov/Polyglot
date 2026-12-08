import {
  FEATURE_KEYS,
  type LearningMistake,
  mistakeCategoryLabel,
  RESOLVE_STREAK,
  recordMistakeAnswer,
  type SupportedLang,
} from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";
import { featureLocked, hasFeature, learnerSettings } from "./learn-shared.js";

const PAGE = 30;
const DUE_BATCH = 20;
// The dashboard's "what trips you up" looks at the last month, so an old habit already fixed fades out.
const CATEGORY_WINDOW_DAYS = 30;

const listQuery = z.object({
  source: z.enum(["conversation", "grammar_check"]).optional(),
  resolved: z.enum(["0", "1"]).optional(),
  offset: z.coerce.number().int().min(0).max(10_000).optional(),
});
const idParams = z.object({ id: z.coerce.number().int().positive() });
const answerBody = z.object({ knew: z.boolean() });

function toCard(m: LearningMistake, lang: SupportedLang) {
  return {
    id: m.id,
    source: m.source,
    sessionId: m.sessionId,
    lang: m.lang,
    context: m.context,
    fragment: m.fragment,
    correction: m.correction,
    category: m.category,
    categoryLabel: mistakeCategoryLabel(m.category, lang),
    explanation: m.explanation,
    example: m.example,
    streak: m.streak,
    resolved: m.resolvedAt !== null,
    createdAt: m.createdAt.toISOString(),
  };
}

/** "My mistakes" (Task 88): every section's mistakes in one place, and their review queue. */
export function mistakeRoutes(app: FastifyInstance, services: WebServices, now: () => Date = () => new Date()) {
  const repo = services.learningMistakeRepository;

  app.get("/api/mistakes", async (request, reply) => {
    const query = listQuery.safeParse(request.query);
    if (!query.success) return reply.status(400).send({ code: "invalid_request" });
    const user = request.learner;
    if (!(await hasFeature(services, user, FEATURE_KEYS.liveConversation))) {
      return featureLocked(reply, FEATURE_KEYS.liveConversation);
    }
    const { lang } = await learnerSettings(services, user);
    const at = now();
    const since = new Date(at.getTime() - CATEGORY_WINDOW_DAYS * 24 * 60 * 60 * 1000);
    const offset = query.data.offset ?? 0;
    const [totals, categories, dueCount, items] = await Promise.all([
      repo.totals(user.id),
      repo.categoryCounts(user.id, since),
      repo.countDue(user.id, at),
      repo.list(user.id, {
        source: query.data.source ?? null,
        resolved: query.data.resolved === "1",
        limit: PAGE + 1,
        offset,
      }),
    ]);
    return {
      totals,
      dueCount,
      resolveStreak: RESOLVE_STREAK,
      categories: categories.map((c) => ({ ...c, label: mistakeCategoryLabel(c.category, lang) })),
      items: items.slice(0, PAGE).map((m) => toCard(m, lang)),
      nextOffset: items.length > PAGE ? offset + PAGE : null,
    };
  });

  app.get("/api/mistakes/due", async (request, reply) => {
    const user = request.learner;
    if (!(await hasFeature(services, user, FEATURE_KEYS.liveConversation))) {
      return featureLocked(reply, FEATURE_KEYS.liveConversation);
    }
    const { lang } = await learnerSettings(services, user);
    const at = now();
    const [items, dueCount] = await Promise.all([repo.listDue(user.id, at, DUE_BATCH), repo.countDue(user.id, at)]);
    return { dueCount, resolveStreak: RESOLVE_STREAK, items: items.map((m) => toCard(m, lang)) };
  });

  app.post("/api/mistakes/:id/answer", async (request, reply) => {
    const params = idParams.safeParse(request.params);
    const body = answerBody.safeParse(request.body);
    if (!params.success || !body.success) return reply.status(400).send({ code: "invalid_request" });
    const user = request.learner;
    if (!(await hasFeature(services, user, FEATURE_KEYS.liveConversation))) {
      return featureLocked(reply, FEATURE_KEYS.liveConversation);
    }
    const result = await recordMistakeAnswer(repo, {
      userId: user.id,
      mistakeId: params.data.id,
      knew: body.data.knew,
      now: now(),
    });
    return result ?? reply.status(404).send({ code: "not_found" });
  });
}
