import type { MailMessage } from "@polyglot/core";

export function toAttachments(attachments: MailMessage["attachments"]) {
  return attachments?.map(({ filename, mime, bytes }) => ({
    filename,
    contentType: mime,
    content: Buffer.from(bytes),
  }));
}
