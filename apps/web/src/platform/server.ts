import { ApiError, type ErrorBody } from "../client/api-error";
import type { Server, StreamOptions } from "../client/ports";
import { loginUrl } from "../lib/return-path";
import { outdatedBy } from "./required-update";
import { noteServerPlan } from "./server-plan";
import { noteWrite } from "./server-writes";

const LOGIN_PATH = "/login/";

/** Back to the same page after signing in: a lost session should cost a login, not the learner's place. */
function signInAgain(response: Response): void {
  if (response.status === 401 && window.location.pathname !== LOGIN_PATH) {
    window.location.replace(loginUrl(window.location.pathname, window.location.search));
  }
}

export async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  options: Pick<RequestInit, "keepalive"> = {},
): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    credentials: "same-origin",
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    ...options,
  });

  noteServerPlan(response);
  // Whatever it refused, the cause is this old page: neither a sign-in nor another try would help.
  if (outdatedBy(response) && !response.ok) throw new ApiError(426, { code: "update_required" });

  signInAgain(response);

  if (!response.ok) {
    const parsed: ErrorBody = await response.json().catch(() => ({}));
    throw new ApiError(response.status, parsed);
  }

  noteWrite(method, path);
  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

const NDJSON = "application/x-ndjson";

/** Reads the answer line by line as it arrives; `onLine` returns true to stop. */
async function stream<Line, Whole>(
  path: string,
  body: Blob | object,
  onLine: (line: Line) => unknown,
  { signal, signsIn = false }: StreamOptions = {},
): Promise<Whole | undefined> {
  const sound = body instanceof Blob;
  const response = await fetch(`/api${path}`, {
    method: "POST",
    signal,
    credentials: "same-origin",
    headers: { "Content-Type": sound ? "audio/wav" : "application/json", Accept: `${NDJSON}, application/json` },
    body: sound ? body : JSON.stringify(body),
  });
  if (signsIn) {
    noteServerPlan(response);
    signInAgain(response);
  }
  if (!response.ok) throw new ApiError(response.status, await response.json().catch(() => ({})));
  if (!response.headers.get("content-type")?.includes(NDJSON)) return (await response.json()) as Whole;
  if (!response.body) throw new ApiError(500, {});
  await readNdjson(response.body, onLine);
}

/** A line that is not JSON reads as a server error, like a broken plain-JSON reply. */
async function readNdjson<Line>(body: ReadableStream<BufferSource>, onLine: (line: Line) => unknown): Promise<void> {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let buffered = "";
  for (;;) {
    const { value, done } = await reader.read();
    buffered += value ?? "";
    const lines = buffered.split("\n");
    buffered = done ? "" : (lines.pop() ?? "");
    for (const raw of lines) {
      if (raw.trim() === "") continue;
      let line: Line;
      try {
        line = JSON.parse(raw) as Line;
      } catch {
        throw new ApiError(500, {});
      }
      if (onLine(line) === true) {
        await reader.cancel().catch(() => undefined);
        return;
      }
    }
    if (done) return;
  }
}

async function sound(path: string, body?: unknown): Promise<Blob> {
  const response = await fetch(
    `/api${path}`,
    body === undefined
      ? { credentials: "same-origin" }
      : {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
  );
  if (!response.ok) {
    const parsed: ErrorBody = await response.json().catch(() => ({}));
    throw new ApiError(response.status, parsed);
  }
  return response.blob();
}

async function upload<T>(path: string, type: string, file: Blob): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": type },
    body: file,
  });
  if (!response.ok) throw new ApiError(response.status, await response.json().catch(() => ({})));
  return (await response.json()) as T;
}

/** The site's server, behind the page's own session cookie. */
export const server: Server = { request, stream, sound, upload };
