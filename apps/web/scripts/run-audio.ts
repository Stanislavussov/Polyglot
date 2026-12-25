// Records the host's voice of "Run by the phrase" into public/run/audio, so a run never calls the AI.
// Only missing phrases are made: delete a file to record it again. Needs ffmpeg.
//   op run --env-file=.env -- pnpm --filter @polyglot/web run:audio
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { fullPhrase, type RunPhrase } from "@polyglot/core/run-phrases";

const OUT = fileURLToPath(new URL("../public/run/audio", import.meta.url));
const PHRASES = fileURLToPath(
  new URL("../../../packages/core/src/modules/game-phrases/datasets/run-phrases.json", import.meta.url),
);
const { OPENROUTER_API_KEY } = process.env;
if (!OPENROUTER_API_KEY) throw new Error("OPENROUTER_API_KEY is not set");

const AT_ONCE = 12;
// The first phrases were recorded without a script; this voice was matched to them by comparing recordings.
const HOST = { model: "google/gemini-3.8-flash-tts", voice: "Aoede", response_format: "pcm" };
const RAW = ["-f", "s16le", "-ar", "24000", "-ac", "1"];
// Each clip comes at its own loudness; this is the loudness of the first phrases.
const EVEN = "loudnorm=I=-18:TP=-1.5";

async function record(phrase: RunPhrase): Promise<void> {
  const response = await fetch("https://openrouter.ai/api/v1/audio/speech", {
    method: "POST",
    headers: { Authorization: `Bearer ${OPENROUTER_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ ...HOST, input: fullPhrase(phrase) }),
  });
  if (!response.ok) throw new Error(`${phrase.id}: ${response.status} ${await response.text()}`);
  const mp3 = ["-af", EVEN, "-ar", "24000", "-ac", "1", "-b:a", "56k", `${OUT}/${phrase.id}.mp3`];
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", ...RAW, "-i", "pipe:0", ...mp3], {
    input: Buffer.from(await response.arrayBuffer()),
  });
  process.stdout.write(`${phrase.id}: ${fullPhrase(phrase)}\n`);
}

const phrases = JSON.parse(readFileSync(PHRASES, "utf8")) as RunPhrase[];
const missing = phrases.filter(({ id }) => !existsSync(`${OUT}/${id}.mp3`));
await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    for (let phrase = missing.shift(); phrase; phrase = missing.shift()) await record(phrase);
  }),
);
