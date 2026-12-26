import {
  type AIPort,
  AITimeoutError,
  adviceFacts,
  adviseOnPath,
  buildAiFailover,
  buildQuotaPorts,
  cleanTopics,
  errorFields,
  FEATURE_KEYS,
  findSkill,
  hasPlacementTest,
  isLearningTopicId,
  isMonthKey,
  lastSummaryBefore,
  learningPlans,
  localDayKey,
  logEvent,
  MAX_QUICK_LOOKUP_LENGTH,
  MAX_SCENE_LINES,
  MENTOR_MAX_INPUT_LENGTH,
  nameOwnLevel,
  PATH_MINUTES,
  PATH_NOTE_LENGTH,
  PATH_SKILL_IDS,
  type PathDeed,
  type PathPlan,
  PLACEMENT_LEVELS,
  type PlacementStep,
  pathHistory,
  placementLean,
  placementOf,
  placementOpensAt,
  placementOptions,
  placementSummary,
  playScene,
  recordAiUsage,
  resolveMentorModels,
  SHORT_PLAN_DAYS,
  SKILL_AIM_COUNT,
  type SummarySpan,
  type SupportedLang,
  summaryRetryMark,
  sumUpMonth,
  TRANSLATION_HARD_TIMEOUT_MS,
  takePlacement,
  tickSkill,
  topicOfDay,
  topicsInUse,
  type User,
} from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";
import { featureLocked, hasFeature, learnerSettings, learnerZone } from "./learn-shared.js";
import { openMentorCall } from "./mentor-chat.js";
import { saveWordAsCard } from "./save-word.js";

const levelBody = z.object({ lang: z.string().max(8), answers: z.string().max(32) });

const choiceBody = z.object({ on: z.boolean() });

const skillId = z.string().refine((id) => PATH_SKILL_IDS.includes(id));

/** Longer lists and words are cut to what is kept, not refused: the page cuts them by the same rule. */
const topicsBody = z.object({ topics: z.array(z.string().max(500)).max(50) });

/** Kept for the history: a very long line is cut, not refused, or the tick beside it would be lost. */
const heard = z.string().transform((text) => text.trim().slice(0, 500));

const planBody = z.object({
  lang: z.string().max(8),
  /** The level the learner says they have; null: only starting. */
  level: z.enum(PLACEMENT_LEVELS).nullable().optional(),
  minutes: z
    .number()
    .refine((value) => (PATH_MINUTES as readonly number[]).includes(value))
    .optional(),
  skill: z.object({ id: skillId, done: z.boolean() }).optional(),
  practicedToday: z.boolean().optional(),
  /** The scene of `skill`, played to its end: the learner's words for each aim, and what is better said another way. */
  scene: z
    .object({
      said: z.array(heard).length(SKILL_AIM_COUNT),
      better: z.array(z.object({ said: heard, say: heard })).max(MAX_SCENE_LINES),
      /** The talk itself, to be read again in the history. */
      lines: z
        .array(
          z.object({
            role: z.enum(["user", "assistant"]),
            content: z.string().max(4_000),
            meaning: z.string().max(4_000).optional(),
            better: z.object({ said: heard, say: heard }).nullish(),
            got: z.array(z.number().int().min(0).max(SKILL_AIM_COUNT)).max(SKILL_AIM_COUNT).optional(),
          }),
        )
        .max(MAX_SCENE_LINES)
        .optional(),
    })
    .optional(),
  started: z.boolean().optional(),
  /** Empty takes it away. The page stops at the same length, so a longer one is cut, not refused. */
  note: z.string().max(5_000).optional(),
  /** Sets out on a short route from today, or back to the Ascent itself. */
  short: z.literal(SHORT_PLAN_DAYS).nullable().optional(),
});

const historyQuery = z.object({ month: z.string().refine(isMonthKey).optional() });

const adviceBody = z.object({ lang: z.string().max(8) });

const wordBody = z.object({
  lang: z.string().max(8),
  text: z.string().trim().min(1).max(MAX_QUICK_LOOKUP_LENGTH),
});

const sceneBody = z.object({
  lang: z.string().max(8),
  skill: skillId,
  lines: z
    .array(
      z.discriminatedUnion("role", [
        z.object({ role: z.literal("user"), content: z.string().trim().min(1).max(MENTOR_MAX_INPUT_LENGTH) }),
        // The character's own lines come back from the browser: capped, since they are read by the model again.
        z.object({ role: z.literal("assistant"), content: z.string().min(1).max(4_000) }),
      ]),
    )
    .max(MAX_SCENE_LINES),
  done: z.array(z.boolean()).length(SKILL_AIM_COUNT),
  secret: z.number().int().min(0).optional(),
  answer: z.number().int().min(0).optional(),
});

function toStep(step: PlacementStep, lang: SupportedLang) {
  if (step.status === "done") return { status: step.status, ...placementSummary(step.range, lang, step.lean) };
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
    const [results, scenes, ascent] = await Promise.all([
      services.placementRepository.all(user.id),
      hasFeature(services, user, FEATURE_KEYS.mentor),
      hasFeature(services, user, FEATURE_KEYS.path),
    ]);
    const plans = await learningPlans(services, user.id, { timezone: zone, interfaceLang: lang, scenes, now: at });
    const languages = (settings?.learningLangs ?? []).filter(hasPlacementTest).map((code) => {
      const { last, test } = placementOf(results, code);
      const plan = plans.get(code) ?? null;
      return {
        lang: code,
        level: last ? { ...placementSummary(last, lang, placementLean(last)), from: last.from } : null,
        tested: test !== undefined,
        opensAt: placementOpensAt(test, user, at)?.toISOString() ?? null,
        // The summaries are a part of the Ascent, written by the model: a short route alone asks for none.
        plan: plan && (ascent ? plan : { ...plan, summariesDue: [] }),
      };
    });
    return { languages };
  }

  app.get("/api/path", async (request) => pathOf(request.learner, request.query));

  app.get("/api/path/history", async (request, reply) => {
    const query = historyQuery.safeParse(request.query);
    if (!query.success) return reply.status(400).send({ code: "invalid_request" });
    const { settings, lang } = await learnerSettings(services, request.learner);
    const timezone = learnerZone(settings?.timezone, request.query);
    return pathHistory(services, request.learner.id, { timezone, interfaceLang: lang, now: now(), ...query.data });
  });

  app.put("/api/path", async (request, reply) => {
    const body = planBody.safeParse(request.body);
    if (!body.success) return reply.status(400).send({ code: "invalid_request" });
    const user = request.learner;
    const { lang, practicedToday, started, minutes, skill, note, scene, level, short } = body.data;
    const { settings } = await learnerSettings(services, user);
    if (!settings?.learningLangs?.includes(lang)) return reply.status(400).send({ code: "invalid_request" });
    if (short !== undefined) {
      const needed = short === null ? FEATURE_KEYS.path : FEATURE_KEYS.shortRoute;
      if (!(await hasFeature(services, user, needed))) return featureLocked(reply, needed);
    }
    if (level !== undefined) {
      const named = await nameOwnLevel(services.placementRepository, { userId: user.id, lang, from: level });
      if (!named) return reply.status(400).send({ code: "invalid_request" });
      logEvent("path.level_named", { userId: user.id, lang, from: level });
    }
    const day = localDayKey(learnerZone(settings.timezone, request.query), now());
    // Another length half-way keeps the days walked; after the end a new route begins today.
    const walking = short ? (await pathOf(user, request.query)).languages.find((item) => item.lang === lang) : null;
    const goesOn = walking?.plan?.short?.over === false;
    await services.learningPathRepository.save(user.id, lang, {
      ...(minutes === undefined ? {} : { minutes }),
      ...(skill ? { steps: await tickSkill(services.learningPathRepository, user.id, lang, skill) } : {}),
      ...(practicedToday === undefined ? {} : { practicedOn: practicedToday ? day : null }),
      ...(started === undefined ? {} : { startedOn: started ? day : null }),
      ...(note === undefined ? {} : { note: note.trim().slice(0, PATH_NOTE_LENGTH) || null }),
      ...(short === undefined ? {} : { shortDays: short, ...(goesOn ? {} : { shortFrom: short && day }) }),
    });
    if (short !== undefined) logEvent("path.short_chosen", { userId: user.id, lang, days: short });
    if (skill?.done) {
      const deed: PathDeed = scene ? { kind: "scene", skill: skill.id, ...scene } : { kind: "step", skill: skill.id };
      await services.pathJournalRepository.add(user.id, lang, deed);
    }
    return pathOf(user, request.query);
  });

  // Metered as the mentor is: the same model plays the other person. The scene itself lives in the browser.
  app.post(
    "/api/path/scene",
    { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const body = sceneBody.safeParse(request.body);
      const found = body.success ? findSkill(body.data.skill) : null;
      if (!body.success || !found) return reply.status(400).send({ code: "invalid_request" });
      const { secret = 0, answer } = body.data;
      const { secrets, answers } = found.skill.game ?? { secrets: 1, answers: 0 };
      const onBoard = secret < secrets && (answer === undefined || answer < answers);
      // Only what was done on the board is answered without the learner's own line.
      const answerable = answer !== undefined || body.data.lines.at(-1)?.role !== "assistant";
      if (!onBoard || !answerable) return reply.status(400).send({ code: "invalid_request" });
      const user = request.learner;
      const { lang: learnt, lines, done } = body.data;
      const { settings, lang } = await learnerSettings(services, user);
      if (!settings?.learningLangs?.includes(learnt)) return reply.status(400).send({ code: "invalid_request" });
      const credits = await openMentorCall(services, user, reply);
      if (credits === null) return reply;
      try {
        const { model, fallbackModel } = await resolveMentorModels(services, user.id, user.subscriptionPlan);
        const day = localDayKey(learnerZone(settings.timezone, request.query), now());
        const turn = await playScene(
          {
            ...found,
            lang: learnt,
            interfaceLang: lang,
            lines,
            done,
            secret: body.data.secret,
            answer,
            topic: topicOfDay(topicsInUse(settings), day),
          },
          (prompt, schema, id, options) => services.ai.generateObject(prompt, schema, id, options),
          model,
          {
            userId: user.id,
            budgetMs: TRANSLATION_HARD_TIMEOUT_MS,
            failover: buildAiFailover(TRANSLATION_HARD_TIMEOUT_MS, fallbackModel),
          },
        );
        await recordAiUsage(buildQuotaPorts(services), user.id, "mentor", credits);
        const finished =
          turn.aims.every((aim, index) => aim !== null || done[index]) ||
          (answer !== undefined && turn.aims.at(-1) !== null);
        logEvent("path.scene", {
          userId: user.id,
          skill: found.skill.id,
          lang: learnt,
          lines: lines.length,
          done: finished,
        });
        return turn;
      } catch (err) {
        logEvent("path.scene_failed", { userId: user.id, skill: found.skill.id, ...errorFields(err) }, "error");
        return reply.status(err instanceof AITimeoutError ? 504 : 502).send({ code: "mentor_failed" });
      }
    },
  );

  // Asked by the page itself when the plan says it is time, once a week and once a month at most, so it costs the learner no use of anything.
  app.post(
    "/api/path/advice",
    { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const body = adviceBody.safeParse(request.body);
      if (!body.success) return reply.status(400).send({ code: "invalid_request" });
      const user = request.learner;
      const { lang: learnt } = body.data;
      const at = now();
      const { settings, lang } = await learnerSettings(services, user);
      const zone = learnerZone(settings?.timezone, request.query);
      const options = { timezone: zone, interfaceLang: lang, scenes: true, now: at };
      const plan = (await learningPlans(services, user.id, options)).get(learnt);
      if (!plan || !settings?.learningLangs?.includes(learnt))
        return reply.status(400).send({ code: "invalid_request" });
      const paths = services.learningPathRepository;
      const learner = { lang: learnt, interfaceLang: lang, timezone: zone, topics: topicsInUse(settings) };
      const steps = plan.stages.flatMap(({ skills }) => skills.filter(({ done }) => done).map(({ id }) => id));

      async function sumUp(user: User, plan: PathPlan, span: SummarySpan): Promise<void> {
        if (!(await paths.claimSummary(user.id, learnt, span, at, lastSummaryBefore(span, at)))) return;
        try {
          const [facts, { model, fallbackModel }] = await Promise.all([
            adviceFacts(services, user.id, span, plan, learner, at),
            resolveMentorModels(services, user.id, user.subscriptionPlan),
          ]);
          const generateObject: AIPort["generateObject"] = (...call) => services.ai.generateObject(...call);
          const options = {
            userId: user.id,
            budgetMs: TRANSLATION_HARD_TIMEOUT_MS,
            failover: buildAiFailover(TRANSLATION_HARD_TIMEOUT_MS, fallbackModel),
          };
          if (span === "month") {
            const text = await sumUpMonth(facts, generateObject, model, options);
            await paths.save(user.id, learnt, { month: { text, steps } });
            await services.pathJournalRepository.add(user.id, learnt, { kind: "month", text });
            logEvent("path.month", { userId: user.id, lang: learnt });
            return;
          }
          const advice = await adviseOnPath(facts, generateObject, model, options);
          await paths.save(user.id, learnt, { advice: { ...advice, steps } });
          await services.pathJournalRepository.add(user.id, learnt, { kind: "week", text: advice.text });
          logEvent("path.advice", {
            userId: user.id,
            lang: learnt,
            focus: advice.focus,
            minutes: plan.minutes,
            offered: advice.minutes,
          });
        } catch (err) {
          const mark = summaryRetryMark(span, at);
          // The new date must not bring back words that were no longer shown, or were said too early to be.
          const kept =
            span === "week"
              ? { advisedAt: mark, advice: plan.advice }
              : { monthAt: mark, ...(plan.month ? {} : { month: null }) };
          await paths.save(user.id, learnt, kept);
          logEvent("path.advice_failed", { userId: user.id, lang: learnt, span, ...errorFields(err) }, "error");
        }
      }
      await Promise.all(plan.summariesDue.map((span) => sumUp(user, plan, span)));
      return pathOf(user, request.query);
    },
  );

  // A word of a scene is only text: it becomes a card the way a word from a photo does, as one translation.
  app.post(
    "/api/path/words",
    { config: { rateLimit: { max: 60, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const body = wordBody.safeParse(request.body);
      const { settings } = await learnerSettings(services, request.learner);
      if (!body.success || !settings?.learningLangs?.includes(body.data.lang)) {
        return reply.status(400).send({ code: "invalid_request" });
      }
      const { lang, text } = body.data;
      return saveWordAsCard(services, request.learner, reply, { text, sourceLang: lang }, "web");
    },
  );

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
