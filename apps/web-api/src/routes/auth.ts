import { createPasskeyVerifier } from "@polyglot/adapter-auth";
import {
  createAccounts,
  createPasskeys,
  createWebLogin,
  isSwitchedOff,
  type LinkOutcome,
  logEvent,
  PASSKEY_CHANNEL,
  type PasskeyAnswer,
  type SignInSwitch,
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
// Checked in full by the verifier; an id is at most 1023 bytes.
const passkeyBody = z.looseObject({ id: z.string().min(1).max(1400) });
const googleBody = z.object({ credential: z.string().min(1).max(4096) });

export function authRoutes(
  app: FastifyInstance,
  services: WebServices,
  config: Pick<
    WebApiConfig,
    "appOrigin" | "botToken" | "botUsername" | "production" | "devUserId" | "googleClientId" | "adminPanelUrl"
  >,
  now: () => number = () => Math.floor(Date.now() / 1000),
): void {
  // The bot id is the token's public half (before ":"), never the secret part.
  const botId = Number(config.botToken.split(":")[0]);
  // The same rule the bot's auth middleware follows: a web login lands on the bot user's row.
  const accounts = createAccounts({ identities: services.identityRepository, users: services.userRepository });

  const passkeys = createPasskeys({
    verifier: createPasskeyVerifier(config.appOrigin),
    passkeys: services.passkeyRepository,
    accounts,
    identities: services.identityRepository,
  });

  const webLogin = createWebLogin(services.webLoginRepository);

  app.get("/api/auth/config", async () => {
    const groups = await services.settings.getFeatureGroups();
    const offered = (way: SignInSwitch) => !isSwitchedOff(groups, way);
    return {
      botId,
      // The login page adds its own `start` value (core login-link).
      botLoginUrl: `https://t.me/${config.botUsername}`,
      devLogin: config.devUserId !== null,
      googleClientId: services.googleLogin && offered("google") ? config.googleClientId : null,
      passkey: offered("passkey"),
    };
  });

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
    return openAccount(reply, await accounts.signIn(login), login.channel);
  }

  async function openAccount(
    reply: FastifyReply,
    { user, created }: { user: User; created: boolean },
    channel: string,
  ) {
    if (created) logEvent("user.identity_linked", { userId: user.id, onboarded: false, channel });
    return openSession(reply, user, channel);
  }

  async function openSession(reply: FastifyReply, user: User, method: string) {
    if (!user.isActive) return reply.status(401).send({ code: "invalid_login" });
    reply.header("set-cookie", sessionCookie(app.jwt.sign({ sub: user.id }), config.production));
    logEvent("web.login", { userId: user.id, onboarded: user.onboarded, method });
    return toMe(services, user, config);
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
      return toMe(services, user, config);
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

  const readPasskey = (request: FastifyRequest): PasskeyAnswer | null =>
    passkeyBody.safeParse(request.body).data ?? null;

  function refusePasskey(reply: FastifyReply, status: 400 | 401) {
    logEvent("web.login_rejected", { reason: PASSKEY_CHANNEL }, "warn");
    return reply.status(status).send({ code: "invalid_login" });
  }

  app.post("/api/auth/passkey/request", loginLimit, () => passkeys.signInRequest());

  app.post("/api/auth/passkey", loginLimit, async (request, reply) => {
    const answer = readPasskey(request);
    const userId = answer && (await passkeys.signIn(answer));
    const user = userId ? await services.userRepository.findById(userId) : null;
    return user ? openSession(reply, user, PASSKEY_CHANNEL) : refusePasskey(reply, 401);
  });

  app.post("/api/auth/passkey/new/request", loginLimit, () => passkeys.signUpRequest());

  app.post("/api/auth/passkey/new", loginLimit, async (request, reply) => {
    const answer = readPasskey(request);
    const account = answer && (await passkeys.signUp(answer));
    return account ? openAccount(reply, account, PASSKEY_CHANNEL) : refusePasskey(reply, 401);
  });

  // Adding a method to the signed-in account. Two existing accounts are never merged.
  app.get("/api/auth/methods", async (request) => ({
    methods: await accounts.listMethods(request.learner.id),
  }));

  async function answerLink(reply: FastifyReply, userId: number, method: string, outcome: LinkOutcome) {
    logEvent("web.method_linked", { userId, method, outcome });
    if (outcome === "taken" || outcome === "channel_taken") return reply.status(409).send({ code: outcome });
    return { methods: await accounts.listMethods(userId) };
  }

  app.post("/api/auth/link/passkey/request", loginLimit, (request) => passkeys.linkRequest(request.learner));

  app.post("/api/auth/link/passkey", loginLimit, async (request, reply) => {
    const answer = readPasskey(request);
    const outcome = answer && (await passkeys.link(request.learner.id, answer));
    return outcome ? answerLink(reply, request.learner.id, PASSKEY_CHANNEL, outcome) : refusePasskey(reply, 400);
  });

  for (const [method, check] of [
    ["telegram", checkTelegram],
    ["google", checkGoogle],
  ] as const) {
    app.post(`/api/auth/link/${method}`, loginLimit, async (request, reply) => {
      const login = await check(request, reply, 400);
      if (!login) return reply;
      return answerLink(reply, request.learner.id, method, await accounts.link(request.learner.id, login));
    });
  }

  app.post("/api/auth/logout", async (_request, reply) => {
    reply.header("set-cookie", clearedSessionCookie(config.production));
    return reply.status(204).send();
  });
}
