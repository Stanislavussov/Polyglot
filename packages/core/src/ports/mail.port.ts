export interface MailMessage {
  from: string;
  to: string;
  /** Where an answer goes, when that is not the sender. */
  replyTo?: string;
  subject: string;
  text: string;
  attachments?: { filename: string; mime: string; bytes: Uint8Array }[];
}

export interface MailPort {
  /** Rejects when the provider did not accept the message. */
  send(message: MailMessage): Promise<void>;
}

export interface LegalDocumentsPort {
  /**
   * The terms as published now, as a file to attach. A letter must carry them: a link is not a copy the customer keeps.
   * Rejects when they cannot be read.
   */
  terms(lang: "en" | "cs"): Promise<{ filename: string; mime: string; bytes: Uint8Array }>;
}
