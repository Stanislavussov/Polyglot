import fastifyJwt from "@fastify/jwt";
import { WEB_RELEASE, WEB_RELEASE_HEADER } from "@polyglot/core/web-release";
import Fastify, { type FastifyError, type FastifyInstance } from "fastify";
import { installExtensionCors, installExtensionGuard, isExtensionPath } from "./auth/extension-guard.js";
import { readExtensionToken } from "./auth/extension-token.js";
import { originGuard } from "./auth/origin-guard.js";
import { installSessionGuard, PAYMENT_NOTIFY_PATHS, type SessionClaims } from "./auth/session.js";
import { SESSION_TTL_SECONDS, sessionToken } from "./auth/session-cookie.js";
import type { WebApiConfig } from "./config.js";
import { contentSecurityPolicy } from "./csp.js";
import { installFeatureGuard } from "./feature-guard.js";
import { installFeatureTracking } from "./feature-tracking.js";
import { articleRoutes } from "./routes/articles.js";
import { authRoutes } from "./routes/auth.js";
import { cardAudioRoutes } from "./routes/card-audio.js";
import { cardExploreRoutes } from "./routes/card-explore.js";
import { climbTogetherRoutes } from "./routes/climb-together.js";
import { conversationRoutes } from "./routes/conversation.js";
import { dictionaryRoutes } from "./routes/dictionary.js";
import { entryExploreRoutes } from "./routes/entry-explore.js";
import { explainRoutes } from "./routes/explain.js";
import { extensionRoutes } from "./routes/extension.js";
import { feedRoutes } from "./routes/feed.js";
import { friendLiveRoutes } from "./routes/friend-live.js";
import { friendRoutes } from "./routes/friends.js";
import { gamePhraseRoutes } from "./routes/game-phrases.js";
import { learnPracticeRoutes } from "./routes/learn-practice.js";
import { lessonRoutes } from "./routes/lesson.js";
import { loaderRoutes } from "./routes/loader.js";
import { meRoutes } from "./routes/me.js";
import { memeRoutes } from "./routes/memes.js";
import { mentorChatRoutes } from "./routes/mentor-chat.js";
import { mistakeRoutes } from "./routes/mistakes.js";
import { onboardingRoutes } from "./routes/onboarding.js";
import { pathRoutes } from "./routes/path.js";
import { photoRoutes } from "./routes/photo.js";
import { planRoutes } from "./routes/plan.js";
import { practiceRoutes } from "./routes/practice.js";
import { profileRoutes } from "./routes/profile.js";
import { progressRoutes } from "./routes/progress.js";
import { promoRoutes } from "./routes/promo.js";
import { pushRoutes } from "./routes/push.js";
import { reportRoutes } from "./routes/report.js";
import { reviewRoutes } from "./routes/review.js";
import { rulesRoutes } from "./routes/rules.js";
import { settingsRoutes } from "./routes/settings.js";
import { sharedDictionaryRoutes } from "./routes/shared-dictionaries.js";
import { sharedWordRoutes } from "./routes/shared-words.js";
import { snakeRoutes } from "./routes/snake.js";
import { templateRoutes } from "./routes/template.js";
import { testAccountRoutes } from "./routes/test-accounts.js";
import { translateRoutes } from "./routes/translate.js";
import { videoRoutes } from "./routes/videos.js";
import { voiceRoutes } from "./routes/voice.js";
import { wordOfDayRoutes } from "./routes/word-of-day.js";
import { wordPickerRoutes } from "./routes/word-picker.js";
import type { WebServices } from "./services.js";
import { inlineScriptHashes } from "./static-csp.js";

export interface BuildOptions {
  logger?: boolean;
  /** Seconds clock for the login freshness check; tests pin it. */
  now?: () => number;
}

export async function buildWebApiApp(
  services: WebServices,
  config: WebApiConfig,
  options: BuildOptions = {},
): Promise<FastifyInstance> {
  // Reachable only through the nginx reverse proxy: trust exactly that one hop,
  // so the rate limit keys on the real client IP.
  const app = Fastify({ logger: options.logger ?? false, trustProxy: (_address, hop) => hop === 0 });

  await app.register(fastifyJwt, { secret: config.jwtSecret, sign: { expiresIn: SESSION_TTL_SECONDS } });
  installExtensionCors(app);
  // Static files are exempt: one page load fetches ~20 assets, which used up the
  // per-minute budget after a few clicks. The limit guards the API, not the files.
  await app.register(import("@fastify/rate-limit"), {
    global: true,
    max: 120,
    timeWindow: "1 minute",
    allowList: (request) => !request.url.startsWith("/api/"),
    // Per learner: a school or a mobile carrier puts many people behind one address,
    // and they used to share one budget. Requests without a valid session stay per IP.
    keyGenerator: (request) => {
      if (isExtensionPath(request.url)) {
        const extension = readExtensionToken(config.jwtSecret, request.headers.authorization);
        return extension ? `extension:${extension.userId}` : request.ip;
      }
      const token = sessionToken(request, config.production);
      if (token) {
        try {
          return `learner:${app.jwt.verify<SessionClaims>(token).sub}`;
        } catch {
          // A forged or expired token is limited like an anonymous caller.
        }
      }
      return request.ip;
    },
  });

  const csp = contentSecurityPolicy(config.staticDir ? inlineScriptHashes(config.staticDir) : []);
  app.addHook("onSend", async (request, reply) => {
    reply.header("content-security-policy", csp);
    if (request.url.startsWith("/api/")) reply.header(WEB_RELEASE_HEADER, WEB_RELEASE);
    // A cached service worker keeps an old push handler alive; the browser must revalidate it every time.
    if (request.url === "/sw.js") reply.header("cache-control", "no-cache");
    reply.header("x-content-type-options", "nosniff");
    reply.header("referrer-policy", "same-origin");
  });
  app.addHook("preHandler", originGuard(config.appOrigin, PAYMENT_NOTIFY_PATHS));
  installSessionGuard(app, services, config.production);
  installExtensionGuard(app, services, config.jwtSecret);
  installFeatureGuard(app, services);
  // After the guards: a use is somebody's.
  installFeatureTracking(app, services);

  app.setErrorHandler((error: FastifyError, request, reply) => {
    const status = error.statusCode ?? 500;
    if (status >= 500) {
      request.log.error({ err: error }, "Unhandled web-api error");
      return reply.status(500).send({ code: "internal" });
    }
    return reply.status(status).send({ code: error.code ?? "bad_request" });
  });

  // DB-free on purpose: a liveness probe that pings Postgres keeps Neon awake 24/7.
  app.get("/livez", async () => ({ status: "ok" }));

  authRoutes(app, services, config, options.now);
  meRoutes(app, services, config);
  testAccountRoutes(app, services, config.production);
  profileRoutes(app, services);
  friendRoutes(app, services);
  friendLiveRoutes(app, services);
  sharedDictionaryRoutes(app, services);
  sharedWordRoutes(app, services, config.jwtSecret);
  settingsRoutes(app, services, config.vapidPublicKey);
  pushRoutes(app, services, config.vapidPublicKey);
  dictionaryRoutes(app, services);
  translateRoutes(app, services, config.jwtSecret);
  reviewRoutes(app, services);
  snakeRoutes(app, services);
  feedRoutes(app, services);
  gamePhraseRoutes(app, services);
  practiceRoutes(app, services);
  wordOfDayRoutes(app, services);
  explainRoutes(app, services);
  memeRoutes(app, services);
  cardAudioRoutes(app, services);
  cardExploreRoutes(app, services);
  entryExploreRoutes(app, services);
  loaderRoutes(app, services);
  templateRoutes(app, services);
  planRoutes(app, services, config);
  promoRoutes(app, services);
  reportRoutes(app, services);
  mentorChatRoutes(app, services);
  learnPracticeRoutes(app, services, config.jwtSecret);
  wordPickerRoutes(app, services);
  videoRoutes(app, services);
  articleRoutes(app, services);
  progressRoutes(app, services);
  pathRoutes(app, services);
  climbTogetherRoutes(app, services);
  rulesRoutes(app, services);
  onboardingRoutes(app, services, config.jwtSecret);
  voiceRoutes(app, services);
  photoRoutes(app, services);
  conversationRoutes(app, services);
  lessonRoutes(app, services);
  mistakeRoutes(app, services);
  extensionRoutes(app, services, config.jwtSecret);

  if (config.staticDir) {
    await app.register(import("@fastify/static"), { root: config.staticDir, wildcard: false });
    // The link people are given; the page itself is static and reads the code from the query.
    app.get<{ Params: { code: string } }>("/promo/:code", (request, reply) =>
      reply.redirect(`/promo/?code=${encodeURIComponent(request.params.code)}`),
    );
    // Astro emits one directory per page; an unknown non-API path falls back to the app shell.
    app.setNotFoundHandler((request, reply) => {
      if (request.url.startsWith("/api/")) return reply.status(404).send({ code: "not_found" });
      // A script of an earlier build, asked for by a page opened before the deploy: with the start page for an
      // answer, the service worker saved that HTML as the script and the game stayed broken (2026-12-24).
      if (request.url.startsWith("/_astro/")) return reply.status(404).send();
      return reply.sendFile("index.html");
    });
  }

  return app;
}
