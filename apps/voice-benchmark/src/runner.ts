import { buildTurnEndPrompt, plainlyUnfinished, type TurnEndVerdict } from "@polyglot/core";
import type { SttCase, TtsCase, TurnEndCase } from "./cases.js";
import {
  type MistakeOutcome,
  percentile,
  scoreMistake,
  seededOrder,
  type TurnEndTally,
  tallyTurnEnd,
} from "./scoring.js";

export interface VoiceRef {
  model: string;
  voice: string;
}

export interface VoiceBenchmarkDeps {
  speak(text: string, voice: VoiceRef): Promise<Uint8Array>;
  transcribe(audio: Uint8Array, model: string, lang: string, prompt?: string): Promise<string>;
  classifyTurnEnd(prompt: string, model: string): Promise<TurnEndVerdict>;
  /** The production second look: what the conversation would keep of this transcript. */
  repair(transcript: string, model: string, lang: string): Promise<string>;
  saveAudio(fileName: string, bytes: Uint8Array): Promise<void>;
  now(): number;
}

export interface VoiceBenchmarkPlan {
  tts: readonly VoiceRef[];
  /** Reads the STT fixtures aloud; defaults to the first TTS voice. */
  speaker?: VoiceRef;
  stt: readonly string[];
  /** Also run every transcriber with the verbatim hint, to see whether it keeps mistakes better. */
  sttWithPrompt: boolean;
  verbatimPrompt: string;
  turnEnd: readonly string[];
  /** Models for the second look, run over every transcript the STT check produced. */
  repair: readonly string[];
  ttsCases: readonly TtsCase[];
  sttCases: readonly SttCase[];
  turnEndCases: readonly TurnEndCase[];
  /** Seeds the blind order, so two runs never share an A/B layout a rater could memorise. */
  seed: string;
}

export interface TtsClip {
  caseId: string;
  lang: string;
  text: string;
  stress?: "plain" | "stressed";
  /** Blind label shown to the rater; the file name carries the label, never the model. */
  label: string;
  fileName: string;
  voice: VoiceRef;
  latencyMs: number | null;
  error?: string;
}

export interface SttResult {
  caseId: string;
  lang: string;
  model: string;
  prompted: boolean;
  transcript: string;
  outcome: MistakeOutcome | "error";
  latencyMs: number;
  error?: string;
}

export interface RepairResult {
  caseId: string;
  lang: string;
  model: string;
  sttModel: string;
  heard: string;
  transcript: string;
  before: MistakeOutcome;
  after: MistakeOutcome | "error";
  latencyMs: number;
  error?: string;
}

export interface TurnEndResult {
  caseId: string;
  lang: string;
  model: string;
  expected: boolean;
  predicted: boolean;
  /** "rule" when the local pre-check answered and no model call was needed. */
  source: "rule" | "model" | "error";
  latencyMs: number;
  error?: string;
}

export interface VoiceBenchmarkReport {
  schemaVersion: 1;
  createdAt: string;
  tts: { voices: VoiceRef[]; clips: TtsClip[]; latency: Record<string, { p50: number; p95: number; failed: number }> };
  stt: {
    speaker: VoiceRef | null;
    results: SttResult[];
    summary: {
      model: string;
      prompted: boolean;
      kept: number;
      tidied: number;
      lost: number;
      failed: number;
      p50: number;
    }[];
  };
  repair: {
    results: RepairResult[];
    /** erased: a kept mistake the second look corrected away. recovered: a mis-heard one it brought back. */
    summary: { model: string; total: number; erased: number; recovered: number; failed: number; p50: number }[];
  };
  turnEnd: {
    results: TurnEndResult[];
    summary: (TurnEndTally & { model: string; failed: number; modelP50: number; ruleShare: number })[];
  };
}

const LABELS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function voiceKey(voice: VoiceRef): string {
  return voice.voice ? `${voice.model}@${voice.voice}` : voice.model;
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function timed<T>(deps: VoiceBenchmarkDeps, run: () => Promise<T>): Promise<{ value: T; ms: number }> {
  const start = deps.now();
  const value = await run();
  return { value, ms: deps.now() - start };
}

async function runTts(plan: VoiceBenchmarkPlan, deps: VoiceBenchmarkDeps): Promise<TtsClip[]> {
  const clips: TtsClip[] = [];
  for (const ttsCase of plan.ttsCases) {
    const order = seededOrder(plan.tts, `${plan.seed}:${ttsCase.id}`);
    for (const [index, voice] of order.entries()) {
      const label = LABELS[index] ?? String(index + 1);
      const fileName = `tts-${ttsCase.id}-${label}.mp3`;
      const base = {
        caseId: ttsCase.id,
        lang: ttsCase.lang,
        text: ttsCase.text,
        ...(ttsCase.stress ? { stress: ttsCase.stress } : {}),
        label,
        fileName,
        voice,
      };
      try {
        const { value, ms } = await timed(deps, () => deps.speak(ttsCase.text, voice));
        await deps.saveAudio(fileName, value);
        clips.push({ ...base, latencyMs: ms });
      } catch (error) {
        clips.push({ ...base, latencyMs: null, error: message(error) });
      }
    }
  }
  return clips;
}

async function runStt(plan: VoiceBenchmarkPlan, deps: VoiceBenchmarkDeps, speaker: VoiceRef): Promise<SttResult[]> {
  const results: SttResult[] = [];
  const variants = plan.stt.flatMap((model) => [
    { model, prompted: false },
    ...(plan.sttWithPrompt ? [{ model, prompted: true }] : []),
  ]);
  for (const sttCase of plan.sttCases) {
    let audio: Uint8Array;
    try {
      audio = await deps.speak(sttCase.spoken, speaker);
      await deps.saveAudio(`stt-${sttCase.id}.mp3`, audio);
    } catch (error) {
      for (const { model, prompted } of variants) {
        results.push({ ...sttBase(sttCase, model, prompted), outcome: "error", error: `speaker: ${message(error)}` });
      }
      continue;
    }
    for (const { model, prompted } of variants) {
      try {
        const prompt = prompted ? plan.verbatimPrompt : undefined;
        const { value, ms } = await timed(deps, () => deps.transcribe(audio, model, sttCase.lang, prompt));
        results.push({
          ...sttBase(sttCase, model, prompted),
          transcript: value,
          outcome: scoreMistake(value, sttCase),
          latencyMs: ms,
        });
      } catch (error) {
        results.push({ ...sttBase(sttCase, model, prompted), outcome: "error", error: message(error) });
      }
    }
  }
  return results;
}

async function runRepair(
  plan: VoiceBenchmarkPlan,
  deps: VoiceBenchmarkDeps,
  heard: readonly SttResult[],
): Promise<RepairResult[]> {
  const results: RepairResult[] = [];
  for (const stt of heard) {
    const sttCase = plan.sttCases.find((c) => c.id === stt.caseId);
    if (!sttCase || stt.outcome === "error") continue;
    for (const model of plan.repair) {
      const base = {
        caseId: stt.caseId,
        lang: stt.lang,
        model,
        sttModel: stt.model,
        heard: stt.transcript,
        before: stt.outcome,
      };
      try {
        const { value, ms } = await timed(deps, () => deps.repair(stt.transcript, model, stt.lang));
        results.push({ ...base, transcript: value, after: scoreMistake(value, sttCase), latencyMs: ms });
      } catch (error) {
        results.push({ ...base, transcript: "", after: "error", latencyMs: 0, error: message(error) });
      }
    }
  }
  return results;
}

function summarizeRepair(models: readonly string[], results: readonly RepairResult[]) {
  return models.map((model) => {
    const mine = results.filter((r) => r.model === model);
    return {
      model,
      total: mine.length,
      erased: mine.filter((r) => r.before === "kept" && r.after === "tidied").length,
      recovered: mine.filter((r) => r.before !== "kept" && r.after === "kept").length,
      failed: mine.filter((r) => r.after === "error").length,
      p50: percentile(
        mine.filter((r) => r.after !== "error").map((r) => r.latencyMs),
        50,
      ),
    };
  });
}

function sttBase(sttCase: SttCase, model: string, prompted: boolean) {
  return { caseId: sttCase.id, lang: sttCase.lang, model, prompted, transcript: "", latencyMs: 0 };
}

async function runTurnEnd(plan: VoiceBenchmarkPlan, deps: VoiceBenchmarkDeps): Promise<TurnEndResult[]> {
  const results: TurnEndResult[] = [];
  for (const model of plan.turnEnd) {
    for (const turnCase of plan.turnEndCases) {
      const base = { caseId: turnCase.id, lang: turnCase.lang, model, expected: turnCase.complete };
      // Same order as production: the local pre-check first, the model only when it cannot tell.
      if (plainlyUnfinished(turnCase.utterance, turnCase.lang)) {
        results.push({ ...base, predicted: false, source: "rule", latencyMs: 0 });
        continue;
      }
      const prompt = buildTurnEndPrompt({
        utterance: turnCase.utterance,
        lang: turnCase.lang,
        ...(turnCase.tutorLine ? { tutorLine: turnCase.tutorLine } : {}),
      });
      try {
        const { value, ms } = await timed(deps, () => deps.classifyTurnEnd(prompt, model));
        results.push({ ...base, predicted: value.complete, source: "model", latencyMs: ms });
      } catch (error) {
        // Counted as "waits": production falls back to waiting when the check fails.
        results.push({ ...base, predicted: false, source: "error", latencyMs: 0, error: message(error) });
      }
    }
  }
  return results;
}

function summarizeTts(voices: readonly VoiceRef[], clips: readonly TtsClip[]) {
  return Object.fromEntries(
    voices.map((voice) => {
      const mine = clips.filter((clip) => voiceKey(clip.voice) === voiceKey(voice));
      const ms = mine.flatMap((clip) => (clip.latencyMs === null ? [] : [clip.latencyMs]));
      return [voiceKey(voice), { p50: percentile(ms, 50), p95: percentile(ms, 95), failed: mine.length - ms.length }];
    }),
  );
}

function summarizeStt(results: readonly SttResult[]) {
  const keys = [...new Set(results.map((r) => `${r.model}\u0000${r.prompted}`))];
  return keys.map((key) => {
    const [model = "", prompted] = key.split("\u0000");
    const mine = results.filter((r) => r.model === model && String(r.prompted) === prompted);
    const count = (outcome: SttResult["outcome"]) => mine.filter((r) => r.outcome === outcome).length;
    return {
      model,
      prompted: prompted === "true",
      kept: count("kept"),
      tidied: count("tidied"),
      lost: count("lost"),
      failed: count("error"),
      p50: percentile(
        mine.filter((r) => r.outcome !== "error").map((r) => r.latencyMs),
        50,
      ),
    };
  });
}

function summarizeTurnEnd(models: readonly string[], results: readonly TurnEndResult[]) {
  return models.map((model) => {
    const mine = results.filter((r) => r.model === model);
    const byModel = mine.filter((r) => r.source === "model");
    return {
      model,
      ...tallyTurnEnd(mine),
      failed: mine.filter((r) => r.source === "error").length,
      modelP50: percentile(
        byModel.map((r) => r.latencyMs),
        50,
      ),
      ruleShare: mine.length === 0 ? 0 : mine.filter((r) => r.source === "rule").length / mine.length,
    };
  });
}

export async function runVoiceBenchmark(
  plan: VoiceBenchmarkPlan,
  deps: VoiceBenchmarkDeps,
): Promise<VoiceBenchmarkReport> {
  const clips = plan.tts.length > 0 ? await runTts(plan, deps) : [];
  const speaker = plan.speaker ?? plan.tts[0] ?? null;
  if (plan.stt.length > 0 && !speaker) throw new Error("STT needs a speaker voice: pass --speaker or --tts.");
  const sttResults = plan.stt.length > 0 && speaker ? await runStt(plan, deps, speaker) : [];
  const repairResults = plan.repair.length > 0 ? await runRepair(plan, deps, sttResults) : [];
  const turnResults = plan.turnEnd.length > 0 ? await runTurnEnd(plan, deps) : [];
  return {
    schemaVersion: 1,
    createdAt: new Date(deps.now()).toISOString(),
    tts: { voices: [...plan.tts], clips, latency: summarizeTts(plan.tts, clips) },
    stt: { speaker: plan.stt.length > 0 ? speaker : null, results: sttResults, summary: summarizeStt(sttResults) },
    repair: { results: repairResults, summary: summarizeRepair(plan.repair, repairResults) },
    turnEnd: { results: turnResults, summary: summarizeTurnEnd(plan.turnEnd, turnResults) },
  };
}
