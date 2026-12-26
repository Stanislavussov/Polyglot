import type { Connection } from "../client/device-ports";
import { createStore } from "../client/store";

const { get, set, subscribe } = createStore({
  offline: typeof navigator !== "undefined" && navigator.onLine === false,
});
if (typeof window !== "undefined") {
  window.addEventListener("online", () => set({ offline: false }));
  window.addEventListener("offline", () => set({ offline: true }));
}

export const connection: Connection = {
  get,
  subscribe,
  onReturn(listener) {
    window.addEventListener("online", listener);
    return () => window.removeEventListener("online", listener);
  },
};
