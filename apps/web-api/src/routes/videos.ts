import {
  extractVideoId,
  fetchChannel,
  fetchMetadata,
  fetchTranscript,
  formatSegmentedTranscript,
  resolveChannelId,
  searchVideos,
  TranscriptNotAvailableError,
} from "@polyglot/adapter-youtube";
import {
  buildQuotaPorts,
  byLikes,
  type ChannelLinkPort,
  checkVideoAllowance,
  createCreatorAbouts,
  createFreshVideos,
  dayOf,
  errorFields,
  type FoundVideo,
  findCreatorVideos,
  findVideos,
  getVideoCreatorGroups,
  getVideoSuggestionsForLangs,
  logEvent,
  logger,
  processVideo,
  recommendChannel,
  recommendedChannels,
  recordAiUsage,
  resolveVideoSuggestion,
  saveAllVideoPhrases,
  saveVideoPhrase,
  type TranscriptSource,
  translateVideoTitle,
  type User,
  type VideoChannelPort,
  type VideoProcess,
  type VideoSearchPort,
} from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";
import { learnerSettings, meterCredits } from "./learn-shared.js";

const PAGE_SIZE = 5;
const PHRASES_PER_PAGE = 10;
/** Never started or did not work out: nothing to open, so "My videos" leaves them out. */
const UNLISTED: VideoProcess["status"][] = ["pending", "failed"];
/** A run older than this never finished (a restart mid-extraction); expiring it refunds the slot. */
const STALE_PROCESS_MINUTES = 10;

// Built here from the package's exports (not inside the adapter) so a test's module mock of them takes effect.
const youtubeTranscripts: TranscriptSource = {
  async fetch(videoId, language) {
    const transcript = await fetchTranscript(videoId, language);
    return {
      text: formatSegmentedTranscript(transcript.segments),
      type: transcript.type,
      language: transcript.language,
    };
  },
  isPermanent: (error) => error instanceof TranscriptNotAvailableError,
};

// Looked up through the package export at call time so a test's module mock of it takes effect.
const youtubeSearch: VideoSearchPort = { search: (query, lang) => searchVideos(query, lang) };

const youtubeChannels: VideoChannelPort = { read: (channelId, lang) => fetchChannel(channelId, lang) };

const channelLinks: ChannelLinkPort = { resolve: (link) => resolveChannelId(link) };

interface Taste {
  /** Everyone's likes, by YouTube's id. */
  likes: ReadonlyMap<string, number>;
  /** What this learner likes. */
  own: ReadonlySet<string>;
}

/** One learner's like is enough to recommend a thing to the others. */
const tasteView = ({ likes, own }: Taste, id: string | null) => ({
  liked: id !== null && own.has(id),
  recommended: id !== null && likes.has(id),
});

const foundViews = (videos: readonly FoundVideo[], taste: Taste) =>
  byLikes(videos, taste.likes, ({ videoId }) => videoId).map((video) => ({
    ...video,
    url: `https://www.youtube.com/watch?v=${video.videoId}`,
    ...tasteView(taste, video.videoId),
  }));

const langQuery = z.object({ lang: z.string().min(2).max(8) });
const searchQuery = z.union([
  z.object({ lang: z.string().min(2).max(8), creator: z.string().min(1).max(80) }),
  z.object({ lang: z.string().min(2).max(8), q: z.string().trim().min(1).max(100) }),
]);

const submitBody = z.union([
  z.object({ url: z.string().trim().min(1).max(500) }),
  z.object({ suggestion: z.object({ lang: z.string().min(2).max(8), index: z.number().int().min(0) }) }),
]);
const likeBody = z.object({ id: z.string().regex(/^([\w-]{11}|UC[\w-]{22})$/), liked: z.boolean() });
const recommendBody = z.object({ lang: z.string().min(2).max(8), link: z.string().trim().min(1).max(500) });
const titleBody = z.object({ title: z.string().trim().min(1).max(200) });
const RECOMMEND_REFUSALS = { invalid_link: 400, not_fit: 422, daily_limit: 429 } as const;
const idParam = z.object({ id: z.coerce.number().int().positive() });
const pageQuery = z.object({ page: z.coerce.number().int().min(1).default(1) });

function processView(process: VideoProcess) {
  return {
    id: process.id,
    videoId: process.videoId,
    title: process.title,
    channel: process.channel,
    url: process.videoUrl,
    durationSeconds: process.durationSeconds,
    language: process.language,
    status: process.status,
    createdAt: process.createdAt.toISOString(),
  };
}

async function ownProcess(services: WebServices, user: User, id: number): Promise<VideoProcess | null> {
  const process = await services.videoVocabularyRepository.findProcessById(id);
  return process && process.userId === user.id ? process : null;
}

/** The bot's video vocabulary (`lrn:videos`): a YouTube link → phrases → the dictionary. */
export function videoRoutes(app: FastifyInstance, services: WebServices): void {
  const {
    ai,
    settings: siteSettings,
    videoVocabularyRepository: repository,
    videoFeedbackRepository: feedback,
  } = services;
  const tasteOf = async (user: User, ids: string[]): Promise<Taste> => {
    const [likes, own] = await Promise.all([feedback.countLikes(ids), feedback.findLikes(user.id)]);
    return { likes, own: new Set(own) };
  };
  const viewsFor = async (user: User, videos: readonly FoundVideo[]) =>
    foundViews(
      videos,
      await tasteOf(
        user,
        videos.map(({ videoId }) => videoId),
      ),
    );
  // Their id among the creators is the channel's own, so the picture and the line about it are kept like any other's.
  const recommendedIn = async (lang: string) =>
    (await feedback.findRecommendedChannels([lang])).map(({ channelId, name }) => ({ id: channelId, name, channelId }));
  const freshVideos = createFreshVideos({ channels: youtubeChannels, ai, settings: siteSettings, repository });
  const creatorAbouts = createCreatorAbouts({ ai, settings: siteSettings, repository, recommended: recommendedIn });

  app.get("/api/videos", async (request) => {
    const user = request.learner;
    const { page } = pageQuery.parse(request.query);
    const [processes, total, { settings, lang: readerLang }] = await Promise.all([
      services.videoVocabularyRepository.findProcessesByUser(user.id, page, PAGE_SIZE, UNLISTED),
      services.videoVocabularyRepository.countProcessesByUser(user.id, UNLISTED),
      learnerSettings(services, user),
    ]);
    const learningLangs = settings?.learningLangs ?? [];
    const [profiles, abouts, freshDays, added] = await Promise.all([
      repository.findCreatorProfiles(learningLangs),
      repository.findCreatorAbouts(learningLangs, readerLang),
      repository.findFreshVideos(learningLangs),
      feedback.findRecommendedChannels(learningLangs),
    ]);
    const now = new Date();
    const suggestions = getVideoSuggestionsForLangs(learningLangs).map((s) => ({
      ...s,
      videoId: extractVideoId(s.url),
    }));
    const catalog = learningLangs.map((lang) => ({
      lang,
      groups: getVideoCreatorGroups(lang, now),
      today: freshDays.find((day) => day.language === lang && day.day === dayOf(now))?.videos ?? null,
    }));
    const taste = await tasteOf(user, [
      ...suggestions.flatMap(({ videoId }) => videoId ?? []),
      ...added.map(({ channelId }) => channelId),
      ...catalog.flatMap(({ groups, today }) => [
        ...groups.flatMap(({ creators }) => creators.map(({ channelId }) => channelId)),
        ...(today ?? []).map(({ videoId }) => videoId),
      ]),
    ]);
    const of = <T extends { language: string; creatorId: string }>(rows: T[], lang: string, creatorId: string) =>
      rows.find((row) => row.language === lang && row.creatorId === creatorId);
    return {
      videos: processes.map(processView),
      page,
      totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
      suggestions: byLikes(suggestions, taste.likes, ({ videoId }) => videoId).map((s) => ({
        lang: s.lang,
        index: s.index,
        title: s.title,
        channel: s.channel,
        url: s.url,
        videoId: s.videoId,
        flag: services.languageCache.getLangFlag(s.lang),
        ...tasteView(taste, s.videoId),
      })),
      // Per learning language, in the learner's order; a language with no creators is left out.
      creators: catalog.flatMap(({ lang, groups, today }) => {
        if (groups.length === 0) return [];
        const { recommended, rest } = recommendedChannels(
          added
            .filter(({ language }) => language === lang)
            .map(({ channelId, name }) => ({ id: channelId, name, channelId })),
          groups,
          taste.likes,
        );
        return [
          {
            lang,
            // The recommended lead, and are there even when empty: that is where one is added.
            groups: [{ group: "recommended" as const, creators: recommended }, ...rest].map(({ group, creators }) => ({
              group,
              creators: creators.map(({ id, name, channelId }) => ({
                id,
                name,
                channelId,
                avatarUrl: of(profiles, lang, id)?.avatarUrl ?? null,
                about: of(abouts, lang, id)?.about ?? null,
                liked: taste.own.has(channelId),
                recommended: group === "recommended",
              })),
            })),
            // Null: not chosen yet today, the page asks `/fresh` for them.
            fresh: today ? foundViews(today, taste) : null,
          },
        ];
      }),
    };
  });

  /** The day's videos; the first learner of the day waits a few seconds while they are chosen. */
  app.get("/api/videos/fresh", async (request, reply) => {
    const parsed = langQuery.safeParse(request.query);
    if (!parsed.success) return reply.status(400).send({ code: "invalid_request" });
    try {
      const { lang } = parsed.data;
      const videos = await freshVideos(lang);
      return { videos: await viewsFor(request.learner, videos) };
    } catch (error) {
      logger.warn({ lang: parsed.data.lang, ...errorFields(error) }, "Could not choose the day's videos");
      return reply.status(502).send({ code: "search_failed" });
    }
  });

  /** What the creators are about, in the reader's language, writing the lines nobody needed before. */
  app.get("/api/videos/creators", async (request, reply) => {
    const parsed = langQuery.safeParse(request.query);
    if (!parsed.success) return reply.status(400).send({ code: "invalid_request" });
    const { lang: readerLang } = await learnerSettings(services, request.learner);
    const reader = { lang: readerLang, name: services.languageCache.getLangName(readerLang, "en") };
    try {
      return { abouts: Object.fromEntries(await creatorAbouts(parsed.data.lang, reader)) };
    } catch (error) {
      logger.warn({ lang: parsed.data.lang, readerLang, ...errorFields(error) }, "Could not describe the creators");
      return reply.status(502).send({ code: "search_failed" });
    }
  });

  app.get("/api/videos/search", async (request, reply) => {
    const parsed = searchQuery.safeParse(request.query);
    if (!parsed.success) return reply.status(400).send({ code: "invalid_request" });
    const { lang } = parsed.data;
    let found: FoundVideo[] | null;
    try {
      found =
        "creator" in parsed.data
          ? await findCreatorVideos(youtubeChannels, lang, parsed.data.creator, await recommendedIn(lang))
          : await findVideos(youtubeSearch, lang, parsed.data.q);
    } catch {
      return reply.status(502).send({ code: "search_failed" });
    }
    if (found === null) return reply.status(400).send({ code: "invalid_request" });
    return { videos: await viewsFor(request.learner, found) };
  });

  app.put("/api/videos/likes", async (request, reply) => {
    const parsed = likeBody.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "invalid_request" });
    const { id, liked } = parsed.data;
    await (liked ? feedback.saveLike(request.learner.id, id) : feedback.removeLike(request.learner.id, id));
    return reply.status(204).send();
  });

  /** A learner's channel for the others; it takes a few seconds, the channel is read and checked first. */
  app.post("/api/videos/channels", async (request, reply) => {
    const parsed = recommendBody.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "invalid_link" });
    const { lang, link } = parsed.data;
    try {
      const outcome = await recommendChannel(
        { links: channelLinks, channels: youtubeChannels, ai, settings: siteSettings, repository, feedback },
        request.learner.id,
        { code: lang, name: services.languageCache.getLangName(lang, "en") },
        link,
      );
      if ("name" in outcome) return outcome;
      return reply.status(RECOMMEND_REFUSALS[outcome.status]).send({ code: outcome.status });
    } catch (error) {
      logger.warn({ lang, ...errorFields(error) }, "Could not check a recommended channel");
      return reply.status(502).send({ code: "check_failed" });
    }
  });

  app.post("/api/videos/title", async (request, reply) => {
    const parsed = titleBody.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "invalid_request" });
    const { settings, lang: readerLang } = await learnerSettings(services, request.learner);
    const code = settings?.nativeLang ?? readerLang;
    try {
      const outcome = await translateVideoTitle(
        { ...buildQuotaPorts(services), ai, repository },
        request.learner.id,
        parsed.data.title,
        { code, name: services.languageCache.getLangName(code, "en") },
      );
      if (outcome.status === "done") return { translation: outcome.translation };
      return reply.status(429).send({ code: "limit", reason: "daily_ceiling", resetAt: outcome.resetAt.toISOString() });
    } catch (error) {
      logger.warn({ target: code, ...errorFields(error) }, "Could not translate a video's title");
      return reply.status(502).send({ code: "translate_failed" });
    }
  });

  app.post("/api/videos", async (request, reply) => {
    const parsed = submitBody.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "invalid_url" });
    const user = request.learner;
    const fromOnboarding = "suggestion" in parsed.data;
    const url =
      "suggestion" in parsed.data
        ? resolveVideoSuggestion(parsed.data.suggestion.lang, parsed.data.suggestion.index)?.url
        : parsed.data.url;
    const videoId = url ? extractVideoId(url) : null;
    if (!videoId) return reply.status(400).send({ code: "invalid_url" });

    await services.videoVocabularyRepository.expireStaleProcesses(STALE_PROCESS_MINUTES);
    const existing = await services.videoVocabularyRepository.findProcessByUserAndVideo(user.id, videoId);
    if (existing?.status === "completed") return { status: "existing", video: processView(existing) };
    if (existing?.status === "processing") {
      return reply.status(409).send({ code: "already_processing" });
    }

    const allowance = await checkVideoAllowance(services, user, { fromOnboarding });
    if (!allowance.ok) {
      logEvent("limit.reached", { userId: user.id, reason: "video", channel: "web" });
      return reply.status(429).send({ code: "video_limit" });
    }

    // Left before confirming, and in no list to go on from: picking it again asks the same question.
    if (existing?.status === "pending") {
      return {
        status: "confirm",
        video: processView(existing),
        remaining: allowance.remaining,
        limit: allowance.limit,
      };
    }

    let metadata: { title: string; channel: string; durationSeconds: number };
    try {
      metadata = await fetchMetadata(videoId);
    } catch {
      return reply.status(502).send({ code: "metadata_failed" });
    }

    // The process row reserves the allowance slot until confirm or cancel.
    const { settings } = await learnerSettings(services, user);
    const process = await services.videoVocabularyRepository.createProcess({
      userId: user.id,
      videoId,
      videoUrl: `https://www.youtube.com/watch?v=${videoId}`,
      title: metadata.title,
      channel: metadata.channel,
      durationSeconds: metadata.durationSeconds,
      // A best guess the transcript refines.
      language: settings?.learningLangs?.[0] ?? settings?.nativeLang ?? "en",
      isTrial: allowance.isTrial,
    });
    return {
      status: "confirm",
      video: processView(process),
      remaining: allowance.remaining,
      limit: allowance.limit,
    };
  });

  app.post("/api/videos/:id/confirm", async (request, reply) => {
    const params = idParam.safeParse(request.params);
    if (!params.success) return reply.status(400).send({ code: "invalid_request" });
    const user = request.learner;
    const process = await ownProcess(services, user, params.data.id);
    if (!process) return reply.status(404).send({ code: "not_found" });
    if (process.status !== "pending") return reply.status(409).send({ code: "already_processing" });

    // Billed upfront, as in the bot: the extraction runs detached, so there is no later moment to bill on.
    const creditCost = await meterCredits(services, user, reply, "video");
    if (creditCost === null) return reply;
    await recordAiUsage(buildQuotaPorts(services), user.id, "video", creditCost);

    void processVideo(services, process.id, user.id, youtubeTranscripts);
    return reply.status(202).send({ status: "processing" });
  });

  app.post("/api/videos/:id/cancel", async (request, reply) => {
    const params = idParam.safeParse(request.params);
    if (!params.success) return reply.status(400).send({ code: "invalid_request" });
    const process = await ownProcess(services, request.learner, params.data.id);
    if (!process) return reply.status(404).send({ code: "not_found" });
    // Marked failed, which refunds the allowance slot.
    await services.videoVocabularyRepository.updateProcessStatus(process.id, "failed", "Cancelled by user");
    return reply.status(204).send();
  });

  app.get("/api/videos/:id", async (request, reply) => {
    const params = idParam.safeParse(request.params);
    if (!params.success) return reply.status(400).send({ code: "invalid_request" });
    const { page } = pageQuery.parse(request.query);
    const process = await ownProcess(services, request.learner, params.data.id);
    if (!process) return reply.status(404).send({ code: "not_found" });
    const [phrases, total] = await Promise.all([
      services.videoVocabularyRepository.findPhrasesByProcess(
        process.id,
        (page - 1) * PHRASES_PER_PAGE,
        PHRASES_PER_PAGE,
      ),
      services.videoVocabularyRepository.countPhrasesByProcess(process.id),
    ]);
    return {
      video: processView(process),
      page,
      totalPages: Math.max(1, Math.ceil(total / PHRASES_PER_PAGE)),
      totalPhrases: total,
      phrases: phrases.map((p) => ({
        id: p.id,
        phrase: p.phrase,
        nativeTranslation: p.nativeTranslation,
        emoji: p.emoji,
        type: p.phraseType,
        level: p.level,
        context: p.context,
        timestampSeconds: p.timestampSeconds,
        saved: p.savedEntryId !== null,
      })),
    };
  });

  app.post("/api/videos/phrases/:id/save", async (request, reply) => {
    const params = idParam.safeParse(request.params);
    if (!params.success) return reply.status(400).send({ code: "invalid_request" });
    const user = request.learner;
    const phrase = await services.videoVocabularyRepository.findPhraseById(params.data.id);
    const process = phrase ? await ownProcess(services, user, phrase.videoProcessId) : null;
    if (!phrase || !process) return reply.status(404).send({ code: "not_found" });
    if (phrase.savedEntryId) return { saved: 0, alreadySaved: true };
    const sourceLang = services.languageCache.getLang(process.language);
    if (!sourceLang) return reply.status(422).send({ code: "language_not_found" });
    await saveVideoPhrase(services, user.id, process, phrase, sourceLang.id, { plan: user.subscriptionPlan });
    return { saved: 1, alreadySaved: false };
  });

  app.post("/api/videos/:id/save-all", async (request, reply) => {
    const params = idParam.safeParse(request.params);
    if (!params.success) return reply.status(400).send({ code: "invalid_request" });
    const user = request.learner;
    const process = await ownProcess(services, user, params.data.id);
    if (!process) return reply.status(404).send({ code: "not_found" });
    const sourceLang = services.languageCache.getLang(process.language);
    if (!sourceLang) return reply.status(422).send({ code: "language_not_found" });
    const saved = await saveAllVideoPhrases(services, user.id, process, sourceLang.id, { plan: user.subscriptionPlan });
    return { saved, alreadySaved: false };
  });
}
