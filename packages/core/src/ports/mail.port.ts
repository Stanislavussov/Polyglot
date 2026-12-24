export interface MailMessage {
  from: string;
  to: string;
  subject: string;
  text: string;
  attachments?: { filename: string; mime: string; bytes: Uint8Array }[];
}

export interface MailPort {
  /** Rejects when the provider did not accept the message. */
  send(message: MailMessage): Promise<void>;
}
