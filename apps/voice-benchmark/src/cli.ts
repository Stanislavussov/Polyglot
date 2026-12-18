import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { generateObject, generateSpeech, transcribeAudio } from "@polyglot/adapter-ai";
import { applyRepairs, buildTranscriptRepairPrompt, transcriptRepairSchema, turnEndSchema } from "@polyglot/core";
import { config } from "dotenv";
import { STT_CASES, TTS_CASES, TURN_END_CASES, VERBATIM_PROMPT } from "./cases.js";
import { renderListeningPage, renderMarkdownReport, type TtsPrices } from "./report.js";
import { runVoiceBenchmark, type VoiceRef } from "./runner.js";

config({ path: fileURLToPath(new URL("../../../.env", import.meta.url)), quiet: true });

const REPOSITORY_ROOT = fileURLToPath(new URL("../../../", import.meta.url));

export interface CliOptions {
  tts: VoiceRef[];
  speaker?: VoiceRef;
  stt: string[];
  sttWithPrompt: boolean;
  turnEnd: string[];
  repair: string[];
  langs: string[] | null;
  prices: TtsPrices;
  outputDir: string;
}

function argumentValue(args: readonly string[], name: string): string | undefined {
  const index = args.indexOf(name);
  return index === -1 ? undefined : args[index + 1];
}

function list(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

/** "elevenlabs/eleven-v4-turbo@Rachel" → model and voice; "@" because model ids already use ":" and "/". */
export function parseVoice(value: string): VoiceRef {
  const at = value.lastIndexOf("@");
  return at === -1 ? { model: value, voice: "" } : { model: value.slice(0, at), voice: value.slice(at + 1) };
}

function parsePrices(value: string | undefined): TtsPrices {
  const prices: Record<string, number> = {};
  for (const pair of list(value)) {
    const eq = pair.lastIndexOf("=");
    const price = Number(pair.slice(eq + 1));
    if (eq < 1 || !Number.isFinite(price) || price < 0) {
      throw new Error(`--tts-price expects model=usdPerMillionChars, got "${pair}".`);
    }
    prices[pair.slice(0, eq)] = price;
  }
  return prices;
}

export function parseCliOptions(args: readonly string[], now: Date): CliOptions {
  const tts = list(argumentValue(args, "--tts")).map(parseVoice);
  const stt = list(argumentValue(args, "--stt"));
  const turnEnd = list(argumentValue(args, "--turn"));
  const repair = list(argumentValue(args, "--repair"));
  if (repair.length > 0 && stt.length === 0) {
    throw new Error("--repair reads the transcripts of the STT check: pass --stt as well.");
  }
  if (tts.length + stt.length + turnEnd.length === 0) {
    throw new Error(
      "Nothing to run. Pass at least one of --tts <model@voice,...>, --stt <model,...>, --turn <model,...>.",
    );
  }
  const speakerValue = argumentValue(args, "--speaker");
  if (stt.length > 0 && !speakerValue && tts.length === 0) {
    throw new Error("--stt needs a voice to read the fixtures: pass --speaker <model@voice> or --tts.");
  }
  const langs = list(argumentValue(args, "--langs"));
  const stamp = now
    .toISOString()
    .replaceAll(":", "-")
    .replace(/\.\d+Z$/, "Z");
  return {
    tts,
    ...(speakerValue ? { speaker: parseVoice(speakerValue) } : {}),
    stt,
    sttWithPrompt: args.includes("--stt-prompt"),
    turnEnd,
    repair,
    langs: langs.length > 0 ? langs : null,
    prices: parsePrices(argumentValue(args, "--tts-price")),
    outputDir: resolve(argumentValue(args, "--output") ?? join(REPOSITORY_ROOT, "voice-benchmark-out", stamp)),
  };
}

async function main(): Promise<void> {
  const options = parseCliOptions(process.argv.slice(2), new Date());
  const inLangs = <T extends { lang: string }>(cases: readonly T[]) =>
    options.langs ? cases.filter((c) => options.langs?.includes(c.lang)) : cases;
  const audioDir = join(options.outputDir, "audio");
  await mkdir(audioDir, { recursive: true });

  const report = await runVoiceBenchmark(
    {
      tts: options.tts,
      ...(options.speaker ? { speaker: options.speaker } : {}),
      stt: options.stt,
      sttWithPrompt: options.sttWithPrompt,
      verbatimPrompt: VERBATIM_PROMPT,
      turnEnd: options.turnEnd,
      repair: options.repair,
      ttsCases: inLangs(TTS_CASES),
      sttCases: inLangs(STT_CASES),
      turnEndCases: inLangs(TURN_END_CASES),
      seed: options.outputDir,
    },
    {
      speak: async (text, voice) => (await generateSpeech({ text, modelId: voice.model, voice: voice.voice })).bytes,
      transcribe: async (audio, model, lang, prompt) =>
        (
          await transcribeAudio({
            audio,
            format: "mp3",
            modelId: model,
            language: lang,
            ...(prompt ? { prompt } : {}),
          })
        ).text,
      classifyTurnEnd: (prompt, model) =>
        generateObject(prompt, turnEndSchema, model, { maxTokens: 80, temperature: 0 }),
      repair: async (transcript, model, lang) => {
        // The fixtures carry no learner profile; any native language other than the spoken one will do.
        const prompt = buildTranscriptRepairPrompt({
          heard: transcript,
          lang,
          nativeLang: lang === "ru" ? "en" : "ru",
        });
        const result = await generateObject(prompt, transcriptRepairSchema, model, { temperature: 0 });
        return applyRepairs(transcript, result.fixes).text;
      },
      saveAudio: (fileName, bytes) => writeFile(join(audioDir, fileName), bytes),
      now: () => Date.now(),
    },
  );

  await writeFile(join(options.outputDir, "report.json"), `${JSON.stringify(report, null, 2)}\n`, "utf8");
  await writeFile(join(options.outputDir, "report.md"), renderMarkdownReport(report, options.prices), "utf8");
  if (report.tts.clips.length > 0) {
    await writeFile(join(options.outputDir, "listen.html"), renderListeningPage(report), "utf8");
  }
  process.stdout.write(`Voice benchmark saved to ${options.outputDir}\n`);
  if (report.turnEnd.summary.some((row) => row.cutOffs > 0)) {
    process.stdout.write("End of turn: at least one model cut a learner off mid-thought — see report.md.\n");
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
