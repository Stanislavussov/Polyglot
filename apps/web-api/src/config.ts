import { PRODUCTION_BOT_USERNAME } from "@polyglot/core";

export interface WebApiConfig {
  port: number;
  host: string;
  production: boolean;
  botToken: string;
  jwtSecret: string;
  /** The only Origin a state-changing request may come from, e.g. https://learn.polyglot.monster. */
  appOrigin: string;
  /** Built `apps/web` output served at `/`; absent in dev, where Astro serves the pages. */
  staticDir: string | null;
  /** Dev-only one-click login as this user; always null in production. */
  devUserId: number | null;
  /** The bot behind BOT_TOKEN: the plan page's upgrade link and the sign-in link open it. */
  botUsername: string;
  /** VAPID public key the browser subscribes with; null = Web Push off, the web hides the choice. */
  vapidPublicKey: string | null;
  /** Google OAuth client id for "Sign in with Google"; null hides the button. */
  googleClientId: string | null;
  /** The admin panel an admin's menu links to; null hides the line. */
  adminPanelUrl: string | null;
}

const MIN_SECRET_LENGTH = 32;

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name]?.trim();
  if (!value) throw new Error(`web-api: ${name} is required`);
  return value;
}

/** Fails at boot, not on the first login: a missing secret must never yield a running, unsigned service. */
export function loadConfig(env: NodeJS.ProcessEnv): WebApiConfig {
  const jwtSecret = required(env, "WEB_JWT_SECRET");
  if (jwtSecret.length < MIN_SECRET_LENGTH) {
    throw new Error(`web-api: WEB_JWT_SECRET must be at least ${MIN_SECRET_LENGTH} characters`);
  }
  const production = env.NODE_ENV === "production";
  return {
    port: Number.parseInt(env.WEB_API_PORT ?? "3002", 10),
    host: env.HOST ?? "0.0.0.0",
    production,
    botToken: required(env, "BOT_TOKEN"),
    jwtSecret,
    appOrigin: production ? required(env, "WEB_APP_ORIGIN") : (env.WEB_APP_ORIGIN ?? "http://localhost:4322"),
    staticDir: env.WEB_STATIC_DIR?.trim() || null,
    // Never honoured in production, whatever the env says: it signs in without Telegram.
    devUserId: !production && env.WEB_DEV_USER_ID ? Number.parseInt(env.WEB_DEV_USER_ID, 10) : null,
    botUsername: env.WEB_BOT_USERNAME?.trim() || PRODUCTION_BOT_USERNAME,
    vapidPublicKey: env.VAPID_PUBLIC_KEY?.trim() || null,
    googleClientId: env.GOOGLE_CLIENT_ID?.trim() || null,
    // The admin API reads the same variable as a list of allowed origins; the first is the panel itself.
    adminPanelUrl: env.ADMIN_PANEL_URL?.split(",")[0]?.trim() || (production ? null : "http://localhost:4321"),
  };
}
