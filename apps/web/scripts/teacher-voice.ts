// The teacher's voice, recorded once into files, so a game never calls the AI and works offline. Needs ffmpeg.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";

const AT_ONCE = 6;
// Paid for once, so it is a dearer voice than the one for words on demand (FALLBACK_TTS in core). Kids mode has the monster's, made by `kids-lines.py`.
const TEACHER = { model: "elevenlabs/eleven-v4", voice: "sarah", response_format: "mp3" };
// Each clip comes at its own loudness. Silence is not trimmed: that also cut off quiet ends, "scarf" became "scar".
const EVEN = "loudnorm=I=-19:TP=-1.5";

interface Clip {
  id: string;
  text: string;
}

/** Only missing clips are made: delete a file to record it again. `tempo`: 1 is an adult's pace. */
export async function recordMissing(out: string, clips: readonly Clip[], tempo: number): Promise<void> {
  const { OPENROUTER_API_KEY } = process.env;
  if (!OPENROUTER_API_KEY) throw new Error("OPENROUTER_API_KEY is not set");
  const record = async ({ id, text }: Clip): Promise<void> => {
    const response = await fetch("https://openrouter.ai/api/v1/audio/speech", {
      method: "POST",
      headers: { Authorization: `Bearer ${OPENROUTER_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ...TEACHER, input: text }),
    });
    if (!response.ok) throw new Error(`${id}: ${response.status} ${await response.text()}`);
    const sound = Buffer.from(await response.arrayBuffer());
    const mp3 = ["-af", `atempo=${tempo},${EVEN}`, "-ar", "24000", "-ac", "1", "-b:a", "48k", `${out}/${id}.mp3`];
    execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", "pipe:0", ...mp3], { input: sound });
    process.stdout.write(`${id}: ${text}\n`);
  };
  mkdirSync(out, { recursive: true });
  const missing = clips.filter(({ id }) => !existsSync(`${out}/${id}.mp3`));
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let clip = missing.shift(); clip; clip = missing.shift()) await record(clip);
    }),
  );
}
