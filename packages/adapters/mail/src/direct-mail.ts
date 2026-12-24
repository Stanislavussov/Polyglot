import { resolveMx } from "node:dns/promises";
import type { MailMessage, MailPort } from "@polyglot/core";
import { createTransport } from "nodemailer";

const SMTP_PORT = 25;
const TIMEOUT_MS = 20_000;

interface Options {
  /** Name this server introduces itself with. */
  heloName: string;
  port?: number;
  mailServers?: (domain: string) => Promise<string[]>;
}

async function mxHosts(domain: string): Promise<string[]> {
  const records = await resolveMx(domain);
  return records.sort((a, b) => a.priority - b.priority).map((record) => record.exchange);
}

/**
 * Hands the message straight to the recipient domain's own mail server, as any mail server does.
 * No account or key is involved, so it only suits mail to a domain we own: a foreign one would
 * treat an unknown sender as spam.
 */
export function createDirectMail({ heloName, port = SMTP_PORT, mailServers = mxHosts }: Options): MailPort {
  const deliver = async (host: string, { attachments, ...message }: MailMessage) => {
    const transport = createTransport({
      host,
      port,
      name: heloName,
      connectionTimeout: TIMEOUT_MS,
      greetingTimeout: TIMEOUT_MS,
      socketTimeout: TIMEOUT_MS,
      // Server-to-server mail encrypts when offered but cannot insist on a valid certificate:
      // the host name itself comes from unsigned DNS, and many mail servers have a mismatched one.
      tls: { rejectUnauthorized: false },
    });
    await transport.sendMail({
      ...message,
      attachments: attachments?.map(({ filename, mime, bytes }) => ({
        filename,
        contentType: mime,
        content: Buffer.from(bytes),
      })),
    });
  };

  return {
    async send(message) {
      const domain = message.to.slice(message.to.lastIndexOf("@") + 1);
      let failure: unknown = new Error(`no mail server for ${domain}`);
      for (const host of await mailServers(domain)) {
        try {
          return await deliver(host, message);
        } catch (error) {
          failure = error;
        }
      }
      throw failure;
    },
  };
}

/** The one mail wiring every app uses; null outside production, so a local report mails nobody. */
export function directMailFromEnv(env: NodeJS.ProcessEnv): MailPort | null {
  return env.REPORT_MAIL?.trim() === "on" ? createDirectMail({ heloName: "polyglot.monster" }) : null;
}
