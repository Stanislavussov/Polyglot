/** What the API said, for a person: its refusals come as `{"error": "…"}`, a crash as Fastify's `message`. */
export function errorText(body: string, fallback: string): string {
  try {
    const { message, error } = JSON.parse(body) as { message?: unknown; error?: unknown };
    const said = message ?? error;
    if (typeof said === "string" && said) return said;
  } catch {
    // Not JSON: a proxy's page or plain text, shown as it is.
  }
  return body || fallback;
}
