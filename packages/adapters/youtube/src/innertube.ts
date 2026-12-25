/** The youtube.com web client's internal API. Undocumented, so its answers are walked defensively. */
const BASE_URL = "https://www.youtube.com/youtubei/v1";
const CLIENT_VERSION = "2.20250101.00.00";
export const INNERTUBE_TIMEOUT_MS = 8000;

export type Json = Record<string, unknown>;

export function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function asObject(value: unknown): Json {
  return isObject(value) ? value : {};
}

/** Every object kept under `key`, however deep it is. */
export function collect(node: unknown, key: string, out: Json[] = []): Json[] {
  if (Array.isArray(node)) {
    for (const item of node) collect(item, key, out);
  } else if (isObject(node)) {
    for (const [name, value] of Object.entries(node)) {
      if (name === key && isObject(value)) out.push(value);
      else collect(value, key, out);
    }
  }
  return out;
}

/** "12:34" / "1:02:03" → seconds; null for anything else ("LIVE", missing). */
export function parseDuration(label: string | null): number | null {
  if (!label || !/^\d+(:\d{2}){1,2}$/.test(label)) return null;
  return label.split(":").reduce((total, part) => total * 60 + Number.parseInt(part, 10), 0);
}

export class InnertubeError extends Error {
  constructor(
    endpoint: string,
    readonly status: number,
  ) {
    super(`YouTube ${endpoint} failed: ${status}`);
  }
}

type Endpoint = "search" | "browse" | "navigation/resolve_url";

export async function innertube(endpoint: Endpoint, lang: string, request: Json): Promise<unknown> {
  const response = await fetch(`${BASE_URL}/${endpoint}?prettyPrint=false`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      context: { client: { clientName: "WEB", clientVersion: CLIENT_VERSION, hl: lang } },
      ...request,
    }),
    signal: AbortSignal.timeout(INNERTUBE_TIMEOUT_MS),
  });
  if (!response.ok) throw new InnertubeError(endpoint, response.status);
  return response.json();
}
