/**
 * What to ask a speech model for. mp3 wherever it is offered: Telegram `sendVoice` and browsers play it as it is.
 * Gemini speech models refuse mp3 (probed 2026-12-25), so their raw sound is encoded by the AI adapter.
 */
export function speechFormat(modelId: string): "mp3" | "pcm" {
  return modelId.startsWith("google/") ? "pcm" : "mp3";
}
