import type { MailPort } from "@polyglot/core";

const ENDPOINT = "https://api.resend.com/emails";
// Room for a 3 MB screenshot on a slow uplink; nobody waits for this call.
const TIMEOUT_MS = 30_000;

/** https://resend.com/docs/api-reference/emails/send-email */
export function createResendMail(apiKey: string, http: typeof fetch = fetch): MailPort {
  return {
    async send({ attachments, ...message }) {
      const response = await http(ENDPOINT, {
        method: "POST",
        headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
        body: JSON.stringify({
          ...message,
          ...(attachments && {
            attachments: attachments.map(({ filename, mime, bytes }) => ({
              filename,
              content_type: mime,
              content: Buffer.from(bytes).toString("base64"),
            })),
          }),
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`resend ${response.status}: ${(await response.text()).slice(0, 300)}`);
    },
  };
}

/** The one mail wiring every app uses; null while no key is set. */
export function resendFromEnv(env: NodeJS.ProcessEnv): MailPort | null {
  const apiKey = env.RESEND_API_KEY?.trim();
  return apiKey ? createResendMail(apiKey) : null;
}
