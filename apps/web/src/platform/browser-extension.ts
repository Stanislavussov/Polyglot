import type { BrowserExtension } from "../client/device-ports";

const ANSWER_WITHIN_MS = 10_000;

/**
 * Passes the connect code to the extension's own script on this page and waits for its word.
 * The code is useless without the secret the extension keeps, so the page may carry it openly;
 * the token the extension gets for it never comes here.
 */
function handCode(code: string): Promise<boolean> {
  return new Promise((resolve) => {
    const finish = (ok: boolean) => {
      window.clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      resolve(ok);
    };
    const onMessage = (event: MessageEvent<unknown>) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      const data = event.data as { type?: unknown; ok?: unknown } | null;
      if (data?.type === "polyglot-connect-result") finish(data.ok === true);
    };
    const timer = window.setTimeout(() => finish(false), ANSWER_WITHIN_MS);
    window.addEventListener("message", onMessage);
    window.postMessage({ type: "polyglot-connect-code", code }, window.location.origin);
  });
}

export const extension: BrowserExtension = { take: handCode };
