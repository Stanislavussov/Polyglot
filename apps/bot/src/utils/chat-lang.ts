import { isSupported, type SupportedLang } from "@polyglot/core";
import type { BotContext } from "../types.js";

/** The language to answer in, also for someone who has no settings yet, only a Telegram language. */
export function resolveChatLang(
  ctx: Pick<BotContext, "from">,
  settings: { interfaceLang: string } | null | undefined,
): SupportedLang {
  const lang = settings?.interfaceLang ?? ctx.from?.language_code?.slice(0, 2) ?? "en";
  return isSupported(lang) ? lang : "en";
}
