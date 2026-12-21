/**
 * The web e2e lane: the real Fastify app, real services and a real Postgres, driven
 * through `app.inject` the way the browser calls it (session cookie + same-origin header).
 */
import { userRepository } from "@polyglot/adapter-db";
import type { FastifyInstance } from "fastify";
import { buildWebApiApp } from "../../app.js";
import { sessionCookie } from "../../auth/session-cookie.js";
import type { WebApiConfig } from "../../config.js";
import { createWebServices } from "../../container.js";
import type { WebServices } from "../../services.js";

const APP_ORIGIN = "http://localhost:4322";

export const HARNESS_JWT_SECRET = "integration-secret-integration-secret-0123";

const CONFIG: WebApiConfig = {
  port: 0,
  host: "127.0.0.1",
  production: false,
  botToken: "TEST:INTEGRATION_FAKE_TOKEN",
  jwtSecret: HARNESS_JWT_SECRET,
  appOrigin: APP_ORIGIN,
  staticDir: null,
  devUserId: null,
  botUsername: "polyglot_test_bot",
  vapidPublicKey: null,
  googleClientId: null,
};

export interface WebResponse {
  status: number;
  body: unknown;
  headers: Record<string, string | string[] | number | undefined>;
}

export interface WebClient {
  get(path: string): Promise<WebResponse>;
  post(path: string, body?: unknown): Promise<WebResponse>;
  put(path: string, body?: unknown): Promise<WebResponse>;
  patch(path: string, body?: unknown): Promise<WebResponse>;
}

export interface WebHarness {
  app: FastifyInstance;
  services: WebServices;
  /** A browser signed in as this user; `issuedSecondsAgo` ages its session. */
  as(userId: number, options?: { issuedSecondsAgo?: number }): WebClient;
  /** A browser with no session. */
  anonymous(): WebClient;
}

/** `overrides` receives the real services, so a stub can wrap one method and keep the rest. */
export async function createWebHarness(
  overrides: (base: WebServices) => Partial<WebServices> = () => ({}),
): Promise<WebHarness> {
  const base = createWebServices();
  const services: WebServices = { ...base, ...overrides(base) };
  const app = await buildWebApiApp(services, CONFIG);
  await app.ready();

  const client = (cookie: string | null): WebClient => {
    const send = async (
      method: "GET" | "POST" | "PUT" | "PATCH",
      url: string,
      payload?: unknown,
    ): Promise<WebResponse> => {
      const headers: Record<string, string> = { origin: APP_ORIGIN };
      if (cookie) headers.cookie = cookie;
      const response = await app.inject({
        method,
        url,
        headers,
        ...(payload === undefined ? {} : { payload: payload as Record<string, unknown> }),
      });
      const text = response.body;
      let body: unknown = text;
      try {
        body = text ? JSON.parse(text) : null;
      } catch {
        // Not JSON (a stream or an empty reply): keep the raw text.
      }
      return { status: response.statusCode, body, headers: response.headers };
    };
    return {
      get: (path) => send("GET", path),
      post: (path, body) => send("POST", path, body ?? {}),
      put: (path, body) => send("PUT", path, body ?? {}),
      patch: (path, body) => send("PATCH", path, body ?? {}),
    };
  };

  return {
    app,
    services,
    as: (userId, options = {}) => {
      const iat = Math.floor(Date.now() / 1000) - (options.issuedSecondsAgo ?? 0);
      return client(sessionCookie(app.jwt.sign({ sub: userId, iat }), false).split(";")[0] ?? "");
    },
    anonymous: () => client(null),
  };
}

/** An onboarded learner, as the web sees one after the welcome flow. */
export async function arrangeWebLearner(
  telegramId: number,
  langs: { nativeLang?: string; learningLangs?: string[] } = {},
): Promise<number> {
  const { nativeLang = "ru", learningLangs = ["de"] } = langs;
  const user = await userRepository.create({ telegramId, username: "web-learner" });
  await userRepository.markOnboarded(user.id);
  await userRepository.updateSettings(user.id, {
    interfaceLang: "en",
    nativeLang,
    learningLangs,
    lastSourceLang: null,
  });
  return user.id;
}
