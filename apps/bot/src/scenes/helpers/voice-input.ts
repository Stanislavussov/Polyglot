/**
 * Voice message → the active mode (Task 80).
 *
 * A voice message is just another way of typing, so once the audio is
 * transcribed it re-enters the ordinary text pipeline — reply-continuation
 * first, then the active mode — instead of always translating. There is no
 * separate "voice card". Everything before that is refusal policy, ordered
 * cheapest-first: a disabled feature falls through untouched, a plan without
 * the feature never reaches Telegram's file API, and an over-long recording is
 * refused before a byte is downloaded.
 */
import {
  enrichTrace,
  errorFields,
  FEATURE_KEYS,
  isSupported,
  logEvent,
  type SupportedLang,
  t,
  tidyTranscript,
} from "@polyglot/core";
import { getRequestSettings } from "../../middlewares/request-settings.js";
import { trackFeature } from "../../observability/product-events.js";
import type { BotContext } from "../../types.js";
import { sendTypingIndicator } from "../../utils/long-op.js";
import { downloadTelegramFile } from "../../utils/telegram-file.js";
import { dispatchByActiveMode } from "./active-mode-dispatch.js";
import { tryHandleMentorReply } from "./mentor-thread.helper.js";
import { ensurePaidFeatureForMessage } from "./paid-feature.helper.js";

/**
 * Returns `true` when the update was consumed. `false` means "not a voice
 * message, or speech-to-text is switched off" — the caller must then apply its
 * own non-text handling, so turning the feature off restores the old behavior
 * exactly.
 */
export async function handleVoiceMessage(ctx: BotContext): Promise<boolean> {
  const voice = ctx.message?.voice;
  if (!voice) return false;

  const stt = await ctx.services.settings.getSttConfig();
  // An empty model id means the same as disabled — there is nothing to call.
  if (!stt.enabled || !stt.modelId.trim()) return false;

  const settings = await getRequestSettings(ctx, ctx.user.id);
  const rawLang = settings?.interfaceLang ?? "en";
  const lang: SupportedLang = isSupported(rawLang) ? rawLang : "en";

  if (!(await ensurePaidFeatureForMessage(ctx, FEATURE_KEYS.voiceInput, lang))) {
    return true;
  }

  if (voice.duration > stt.maxDurationSec) {
    logEvent("voice.too_long", { durationSec: voice.duration, maxDurationSec: stt.maxDurationSec });
    await ctx.reply(t("voiceTooLong", lang, { max: String(stt.maxDurationSec) }));
    return true;
  }

  sendTypingIndicator(ctx);

  enrichTrace({ feature: "voiceInput" });
  let text: string;
  let generationId: string | null;
  try {
    const audio = await downloadTelegramFile(ctx.api, voice.file_id);
    const result = await ctx.services.ai.transcribe({
      audio,
      format: "ogg",
      modelId: stt.modelId,
      userId: ctx.user.id,
    });
    text = tidyTranscript(result.text);
    generationId = result.generationId;
  } catch (err) {
    logEvent("voice.transcribe_failed", { durationSec: voice.duration, ...errorFields(err) }, "error");
    await ctx.reply(t("voiceTranscriptionFailed", lang));
    return true;
  }

  if (!text) {
    logEvent("voice.transcribe_empty", { durationSec: voice.duration });
    await ctx.reply(t("voiceTranscriptionFailed", lang));
    return true;
  }

  trackFeature(ctx, "voiceInput");
  logEvent("voice.transcribed", { durationSec: voice.duration, chars: text.length, generationId });

  // A voice reply to a mentor answer continues that thread, exactly as a typed
  // reply does; otherwise the active mode decides who answers.
  if (ctx.message?.reply_to_message && (await tryHandleMentorReply(ctx, text))) {
    return true;
  }
  await dispatchByActiveMode(ctx, text);
  return true;
}
