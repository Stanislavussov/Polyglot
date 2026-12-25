import { type BotSignalPort, botSignalPath, errorFields, logEvent } from "@polyglot/core";

const TIMEOUT_MS = 3000;

/** Tells the bot over the compose network; without a URL (local dev) nothing is sent. */
export function createBotSignals(botUrl: string | undefined, fetchImpl: typeof fetch = fetch): BotSignalPort {
  const base = botUrl?.trim().replace(/\/$/, "");
  return {
    send(signal) {
      if (!base) return;
      void fetchImpl(`${base}${botSignalPath(signal)}`, { method: "POST", signal: AbortSignal.timeout(TIMEOUT_MS) })
        .then((response) => {
          if (!response.ok) logEvent("bot_signal.failed", { signal, status: response.status }, "warn");
        })
        .catch((err: unknown) => logEvent("bot_signal.failed", { signal, ...errorFields(err) }, "warn"));
    },
  };
}
