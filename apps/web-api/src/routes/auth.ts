import {
  createAccounts,
  createWebLogin,
  logEvent,
  TELEGRAM_CHANNEL,
  type User,
  type VerifiedLogin,
} from "@polyglot/core";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { clearedSessionCookie, sessionCookie } from "../auth/session-cookie.js";
import { telegramLoginSchema, verifyTelegramLogin } from "../auth/telegram-hash.js";
import type { WebApiConfig } from "../config.js";
import type { WebServices } from "../services.js";
import { toMe } from "./me.js";

const claimBody = z.object({ secret: z.string().min(1).max(64) });
const googleBody = z.object({ credential: z.string().min(1).max(4096) });

export function authRoutes(
  app: FastifyInstance,
  services: WebServices,
  config: Pick<WebApiConfig, "botToken" | "botUsername" | "production" | "devUserId" | "googleClientId">,
  now: () => number = () => Math.floor(Date.now() / 1000),
): void {
  // The bot id is the token's public half (before ":"), never the secret part.
  const botId = Number(config.botToken.split(":")[0]);
  // The same rule the bot's auth middleware follows: a web login lands on the bot user's row.
  const accounts = createAccounts({ identities: services.identityRepository, users: services.userRepository });

  const webLogin = createWebLogin(services.webLoginRepository);

  app.get("/api/auth/config", async () => ({
    botId,
    // The login page adds its own `start` value (core login-link).
    botLoginUrl: `https://t.me/${config.botUsername}`,
    devLogin: config.devUserId !== null,
    googleClientId: services.googleLogin ? config.googleClientId : null,
  }));

  /**
   * The Telegram widget payload, checked; the reply is already sent when this returns null.
   * `rejectWith`: 401 on the login routes, 400 when linking, where a 401 would make the
   * browser drop the learner's still-valid session and send them to the login page.
   */
  async function checkTelegram(
    request: FastifyRequest,
    reply: FastifyReply,
    rejectWith: 400 | 401,
  ): Promise<VerifiedLogin | null> {
    const parsed = telegramLoginSchema.safeParse(request.body);
    if (!parsed.success) {
      await reply.status(rejectWith).send({ code: "invalid_login" });
      return null;
    }
    const check = verifyTelegramLogin(parsed.data, config.botToken, now());
    if (!check.ok) {
      logEvent("web.login_rejected", { reason: check.reason }, "warn");
      await reply.status(rejectWith).send({ code: "invalid_login" });
      return null;
    }
    return { channel: TELEGRAM_CHANNEL, externalId: String(parsed.data.id), username: parsed.data.username ?? null };
  }

  async function checkGoogle(
    request: FastifyRequest,
    reply: FastifyReply,
    rejectWith: 400 | 401,
  ): Promise<VerifiedLogin | null> {
    const parsed = googleBody.safeParse(request.body);
    const login =
      parsed.success && services.googleLogin ? await services.googleLogin.verify(parsed.data.credential) : null;
    if (!login) {
      logEvent("web.login_rejected", { reason: "google" }, "warn");
      await reply.status(rejectWith).send({ code: "invalid_login" });
    }
    return login;
  }

  async function startSession(reply: FastifyReply, login: VerifiedLogin) {
    const { user, created } = await accounts.signIn(login);
    if (created) logEvent("user.identity_linked", { userId: user.id, onboarded: false, channel: login.channel });
    return openSession(reply, user, login.channel);
  }

  async function openSession(reply: FastifyReply, user: User, method: string) {
    if (!user.isActive) return reply.status(401).send({ code: "invalid_login" });
    reply.header("set-cookie", sessionCookie(app.jwt.sign({ sub: user.id }), config.production));
    logEvent("web.login", { userId: user.id, onboarded: user.onboarded, method });
    return toMe(services, user);
  }

  const loginLimit = { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } };

  const devUserId = config.devUserId;
  if (devUserId !== null) {
    // Registered only outside production (see loadConfig): local runs cannot
    // use the Telegram widget, which refuses localhost as a bot domain.
    app.post("/api/auth/dev", async (_request, reply) => {
      const user = await services.userRepository.findById(devUserId);
      if (!user?.isActive) return reply.status(401).send({ code: "invalid_login" });
      reply.header("set-cookie", sessionCookie(app.jwt.sign({ sub: user.id }), config.production));
      return toMe(services, user);
    });
  }

  app.post("/api/auth/telegram", loginLimit, async (request, reply) => {
    const login = await checkTelegram(request, reply, 401);
    return login ? startSession(reply, login) : reply;
  });

  // Asked every few seconds while the learner confirms in the bot, so it has a wider limit than the other
  // logins. Guessing gains nothing: the secret is 256 random bits.
  const claimLimit = { config: { rateLimit: { max: 120, timeWindow: "1 minute" } } };
  app.post("/api/auth/telegram/claim", claimLimit, async (request, reply) => {
    const parsed = claimBody.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "bad_request" });
    const userId = await webLogin.claim(parsed.data.secret);
    if (userId === null) return { me: null };
    const user = await services.userRepository.findById(userId);
    if (!user?.isActive) return reply.status(401).send({ code: "invalid_login" });
    return { me: await openSession(reply, user, "telegram_bot") };
  });

  app.post("/api/auth/google", loginLimit, async (request, reply) => {
    const login = await checkGoogle(request, reply, 401);
    return login ? startSession(reply, login) : reply;
  });

  // Adding a method to the signed-in account. Two existing accounts are never merged.
  app.get("/api/auth/methods", async (request) => ({
    methods: await accounts.listMethods(request.learner.id),
  }));

  for (const [method, check] of [
    ["telegram", checkTelegram],
    ["google", checkGoogle],
  ] as const) {
    app.post(`/api/auth/link/${method}`, loginLimit, async (request, reply) => {
      const login = await check(request, reply, 400);
      if (!login) return reply;
      const outcome = await accounts.link(request.learner.id, login);
      logEvent("web.method_linked", { userId: request.learner.id, method, outcome });
      if (outcome === "taken" || outcome === "channel_taken") return reply.status(409).send({ code: outcome });
      return { methods: await accounts.listMethods(request.learner.id) };
    });
  }

  app.post("/api/auth/logout", async (_request, reply) => {
    reply.header("set-cookie", clearedSessionCookie(config.production));
    return reply.status(204).send();
  });
}
