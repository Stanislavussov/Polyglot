import { vi } from "vitest";

// vi.waitFor gives up after one second. Work done behind an answer (a shared word reaching the other members) takes more
// than that on a busy machine or a database with network latency, and the test failed though the work did arrive.
// The limit costs nothing when all is well: the wait ends as soon as the check passes.
const WAIT_LIMIT_MS = 10_000;

const waitFor = vi.waitFor;
vi.waitFor = (callback, options) =>
  waitFor(callback, typeof options === "number" ? options : { timeout: WAIT_LIMIT_MS, ...options });
