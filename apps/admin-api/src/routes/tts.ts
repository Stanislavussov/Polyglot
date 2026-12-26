/**
 * TTS settings — read, write, browse available speech models, and probe one.
 *
 * The probe asks the model the way the AI adapter does, in the format its metadata
 * names, so a model or voice that cannot speak is found here and not by a learner.
 */
import { systemSettingsRepository } from "@polyglot/adapter-db";
import { ttsSettingsSchema } from "@polyglot/admin-contracts";
import { FALLBACK_TTS, readSpeechFormat, speechModelUrl, type TtsConfig } from "@polyglot/core";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";

const SETTINGS_KEY = "tts";
const OPENROUTER_FETCH_TIMEOUT_MS = 10_000;
const PROBE_TIMEOUT_MS = 45_000;

/** Gemini bills 25 tokens a second of sound; words and short sentences in our 11 languages came to 2 tokens a character. */
const GEMINI_TOKENS_PER_CHAR = 2;

function pricePerMillionChars(id: string, pricing?: { prompt?: string; completion?: string }): number {
  const perChar = id.startsWith("google/")
    ? Number(pricing?.completion ?? 0) * GEMINI_TOKENS_PER_CHAR
    : Number(pricing?.prompt ?? 0);
  return perChar * 1_000_000;
}

/** Word used to probe a model. Short on purpose — the probe should cost nothing. */
const PROBE_TEXT = "test";

const speechModelsResponseSchema = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      pricing: z.object({ prompt: z.string().optional(), completion: z.string().optional() }).optional(),
      supported_voices: z.array(z.string()).nullish(),
    }),
  ),
});

const probeRequestSchema = z.object({
  modelId: z.string().min(1),
  voice: z.string(),
});

function openRouterHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  if (process.env.OPENROUTER_API_KEY) {
    headers.Authorization = `Bearer ${process.env.OPENROUTER_API_KEY}`;
  }
  return headers;
}

export async function ttsRoutes(app: FastifyInstance) {
  app.get("/tts", async () => {
    const value = await systemSettingsRepository.get<TtsConfig>(SETTINGS_KEY);
    // Fall back to the SHARED default rather than a copy declared here — a
    // route-local default is how the admin panel and the runtime drift apart.
    return { ...FALLBACK_TTS, ...(value ?? {}) };
  });

  app.put("/tts", async (request: FastifyRequest) => {
    const body = ttsSettingsSchema.parse(request.body);
    await systemSettingsRepository.set(SETTINGS_KEY, body);
    return body;
  });

  /**
   * Speech models available on OpenRouter, with their voices — so the admin picks
   * from a live list instead of typing a slug that may not exist.
   */
  app.get("/tts/models", async () => {
    const response = await fetch("https://openrouter.ai/api/v1/models?output_modalities=speech", {
      headers: openRouterHeaders(),
      signal: AbortSignal.timeout(OPENROUTER_FETCH_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`OpenRouter speech models request failed: ${response.status} ${response.statusText}`);
    }

    const body = speechModelsResponseSchema.parse(await response.json());
    const recommendedFirst = (id: string) => (id === FALLBACK_TTS.modelId ? 0 : 1);
    return body.data
      .map((model) => ({
        id: model.id,
        name: model.name,
        voices: model.supported_voices ?? [],
        pricePerMillionChars: pricePerMillionChars(model.id, model.pricing),
        // Set on the one model the product ships with; its voice was chosen along with it.
        recommendedVoice: model.id === FALLBACK_TTS.modelId ? FALLBACK_TTS.voice : null,
      }))
      .sort((a, b) => recommendedFirst(a.id) - recommendedFirst(b.id) || a.name.localeCompare(b.name));
  });

  /**
   * Synthesize one short word with the given model/voice and report what came
   * back. Never throws on a provider rejection — the provider's own message is the
   * useful part, so it is returned as data for the admin to read.
   */
  app.post("/tts/probe", async (request: FastifyRequest) => {
    const { modelId, voice } = probeRequestSchema.parse(request.body);
    const startedAt = Date.now();

    try {
      const metadata = await fetch(speechModelUrl(modelId), {
        signal: AbortSignal.timeout(OPENROUTER_FETCH_TIMEOUT_MS),
      });
      const format = metadata.ok ? readSpeechFormat(await metadata.json()) : "mp3";
      const response = await fetch("https://openrouter.ai/api/v1/audio/speech", {
        method: "POST",
        headers: { ...openRouterHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          model: modelId,
          input: PROBE_TEXT,
          response_format: format,
          ...(voice ? { voice } : {}),
        }),
        signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      });

      const durationMs = Date.now() - startedAt;
      if (!response.ok) {
        return {
          ok: false as const,
          durationMs,
          status: response.status,
          error: (await response.text().catch(() => "")).slice(0, 500),
        };
      }

      const bytes = new Uint8Array(await response.arrayBuffer());
      const contentType = response.headers.get("content-type") ?? "";
      // A 200 carrying something other than mp3 is still a failure for our
      // purposes, unless it is the raw sound we asked for and encode ourselves.
      const isMp3 = contentType.includes("mpeg") || (bytes[0] === 0x49 && bytes[1] === 0x44) || bytes[0] === 0xff;

      return {
        ok: (isMp3 || format === "pcm") && bytes.byteLength > 0,
        durationMs,
        status: response.status,
        bytes: bytes.byteLength,
        contentType,
        ...(isMp3 || format === "pcm"
          ? {}
          : { error: `Model returned ${contentType || "an unknown format"} rather than mp3` }),
      };
    } catch (err) {
      return {
        ok: false as const,
        durationMs: Date.now() - startedAt,
        status: 0,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  });
}
