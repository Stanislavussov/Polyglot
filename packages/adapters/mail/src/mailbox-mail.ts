import type { MailPort } from "@polyglot/core";
import { createTransport } from "nodemailer";
import { toAttachments } from "./attachments.js";

const TIMEOUT_MS = 20_000;
const LOCAL = new Set(["localhost", "127.0.0.1"]);

/**
 * Sends through a mailbox of ours, signed in with its password: the only way strangers' servers do not take us for spam.
 *
 * @param url `smtps://user:password@host:465` or `smtp://user:password@host:587`, both parts percent-encoded.
 */
export function createMailboxMail(url: string): MailPort {
  const { protocol, hostname, port, username, password } = new URL(url);
  const secure = protocol === "smtps:";
  if (!secure && protocol !== "smtp:") throw new Error("SMTP_URL must start with smtps:// or smtp://");
  const user = decodeURIComponent(username);
  const transport = createTransport({
    host: hostname,
    port: port ? Number(port) : secure ? 465 : 587,
    secure,
    // Without it the password would go out in the open when a server does not offer encryption.
    requireTLS: !secure && !LOCAL.has(hostname),
    ...(user && { auth: { user, pass: decodeURIComponent(password) } }),
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS,
  });

  return {
    async send({ attachments, ...message }) {
      await transport.sendMail({
        ...message,
        // A mail server refuses a sender other than the mailbox that signed in; answers still go to the public address.
        ...(user.includes("@") && {
          from: { name: "Polyglot Monster", address: user },
          replyTo: message.replyTo ?? message.from,
        }),
        attachments: toAttachments(attachments),
      });
    },
  };
}

/** The one wiring for letters to customers; null while there is no mailbox, and then nobody gets any. */
export function mailboxMailFromEnv(env: NodeJS.ProcessEnv): MailPort | null {
  const url = env.SMTP_URL?.trim();
  return url ? createMailboxMail(url) : null;
}
