/**
 * The web app origin the bot may link to, or undefined to hide web links. Telegram refuses a
 * message whose URL button is not https (a local http://localhost dev origin included), so such
 * an origin hides the links instead of breaking the message that carries them.
 */
export function linkableWebOrigin(raw: string | undefined): string | undefined {
  return raw?.startsWith("https://") ? raw.replace(/\/+$/, "") : undefined;
}
