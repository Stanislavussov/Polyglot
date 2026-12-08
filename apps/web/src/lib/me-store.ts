import { api } from "./api";
import type { Me } from "./types";

let pending: Promise<Me | null> | null = null;

/** `/api/me`, asked once per page load: the shell and the pages that gate on it share the answer. */
export function loadMe(): Promise<Me | null> {
  pending ??= api.me().catch(() => {
    pending = null;
    return null;
  });
  return pending;
}
