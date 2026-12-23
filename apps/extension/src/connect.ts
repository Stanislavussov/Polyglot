/** Runs only on our connect page: carries its code to the extension and the outcome back. */
import { ask } from "./lib/messages.js";

window.addEventListener("message", (event: MessageEvent<unknown>) => {
  if (event.source !== window || event.origin !== window.location.origin) return;
  const data = event.data as { type?: unknown; code?: unknown } | null;
  if (data?.type !== "polyglot-connect-code" || typeof data.code !== "string") return;
  void ask<null>({ type: "redeem", code: data.code }).then(({ ok }) => {
    window.postMessage({ type: "polyglot-connect-result", ok }, window.location.origin);
  });
});
