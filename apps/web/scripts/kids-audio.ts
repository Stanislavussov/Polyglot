// Records the voices of kids mode once, into public/kids/audio, so a game never calls the AI and works offline.
// Only missing clips are made: delete a file to record it again. Needs ffmpeg.
//   op run --env-file=.env -- pnpm --filter @polyglot/web kids:audio
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { kidsClips } from "../src/lib/kids-content.ts";

const OUT = fileURLToPath(new URL("../public/kids/audio", import.meta.url));
const { OPENROUTER_API_KEY } = process.env;
if (!OPENROUTER_API_KEY) throw new Error("OPENROUTER_API_KEY is not set");

const AT_ONCE = 6;
/** Two voices: one to copy, clear and slow, and one to love. */
const TEACHER = {
  // The voice the rest of the product speaks with (FALLBACK_TTS in core).
  request: { model: "x-ai/grok-voice-tts-1.0", voice: "eve", response_format: "mp3" },
  // It speaks at an adult's pace.
  tempo: "atempo=0.85,",
};
const MONSTER = {
  tempo: "",
  request: {
    model: "google/gemini-3.8-flash-tts",
    voice: "Puck",
    response_format: "wav",
    instructions:
      "A small, silly, friendly cartoon monster talking to a four-year-old: high squeaky voice, giggly, bouncy, never scary, every word clear.",
  },
};
// Each clip comes at its own loudness. Silence is not trimmed: that also cut off quiet ends, "scarf" became "scar".
const EVEN = "loudnorm=I=-19:TP=-1.5";

async function record({ id, text, monster }: ReturnType<typeof kidsClips>[number]): Promise<void> {
  const { request, tempo } = monster ? MONSTER : TEACHER;
  const response = await fetch("https://openrouter.ai/api/v1/audio/speech", {
    method: "POST",
    headers: { Authorization: `Bearer ${OPENROUTER_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ ...request, input: text }),
  });
  if (!response.ok) throw new Error(`${id}: ${response.status} ${await response.text()}`);
  const sound = Buffer.from(await response.arrayBuffer());
  const mp3 = ["-af", `${tempo}${EVEN}`, "-ar", "24000", "-ac", "1", "-b:a", "48k", `${OUT}/${id}.mp3`];
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", "pipe:0", ...mp3], { input: sound });
  process.stdout.write(`${id}: ${text}\n`);
}

mkdirSync(OUT, { recursive: true });
const missing = kidsClips().filter(({ id }) => !existsSync(`${OUT}/${id}.mp3`));
await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    for (let clip = missing.shift(); clip; clip = missing.shift()) await record(clip);
  }),
);
