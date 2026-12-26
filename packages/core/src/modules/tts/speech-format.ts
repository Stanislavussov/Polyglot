import { z } from "zod";

export type SpeechFormat = "mp3" | "pcm";

/** Where OpenRouter says what a speech model can send. Public, and separate from the general models list, which does not. */
export function speechModelUrl(modelId: string): string {
  return `https://openrouter.ai/api/v1/audio/speech/models/${modelId}`;
}

const speechModelSchema = z.object({
  output_modalities: z.array(
    z.object({
      type: z.string(),
      supported_parameters: z
        .object({ response_format: z.object({ values: z.array(z.string()) }).optional() })
        .optional(),
    }),
  ),
});

/**
 * What to ask a speech model for, read from its OpenRouter metadata. mp3 wherever it is offered: Telegram `sendVoice` and
 * browsers play it as it is. Otherwise raw sound, which the AI adapter encodes. Throws for a model that offers neither.
 */
export function readSpeechFormat(metadata: unknown): SpeechFormat {
  const speech = speechModelSchema.parse(metadata).output_modalities.find((output) => output.type === "speech");
  const offered = speech?.supported_parameters?.response_format?.values;
  if (!offered || offered.includes("mp3")) return "mp3";
  if (offered.includes("pcm")) return "pcm";
  throw new Error(`The model offers only ${offered.join(", ")}; mp3 or pcm is needed`);
}
