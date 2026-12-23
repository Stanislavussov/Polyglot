import { describe, expect, it, vi } from "vitest";
import type { SttCase, TtsCase, TurnEndCase } from "./cases.js";
import { renderListeningPage, renderMarkdownReport } from "./report.js";
import { runVoiceBenchmark, type VoiceBenchmarkDeps, type VoiceBenchmarkPlan } from "./runner.js";

const ttsCases: TtsCase[] = [{ id: "en-line-1", lang: "en", text: "Oh, nice! What did you watch?" }];
const sttCases: SttCase[] = [
  { id: "en-tense", lang: "en", spoken: "Yesterday I go home.", keep: ["i go"], tidy: ["i went"] },
];
const turnEndCases: TurnEndCase[] = [
  { id: "done", lang: "en", utterance: "I went home.", complete: true },
  { id: "rule", lang: "en", utterance: "I went to the", complete: false },
  { id: "subordinate", lang: "en", utterance: "When I was a child", complete: false },
];

function plan(overrides: Partial<VoiceBenchmarkPlan> = {}): VoiceBenchmarkPlan {
  return {
    tts: [
      { model: "eleven/v4", voice: "Ada" },
      { model: "google/tts", voice: "" },
    ],
    stt: ["whisper"],
    sttWithPrompt: true,
    verbatimPrompt: "keep mistakes",
    turnEnd: ["lite"],
    repair: [],
    ttsCases,
    sttCases,
    turnEndCases,
    seed: "seed",
    ...overrides,
  };
}

function deps(overrides: Partial<VoiceBenchmarkDeps> = {}): VoiceBenchmarkDeps & { saved: string[] } {
  const saved: string[] = [];
  let clock = 0;
  return {
    saved,
    speak: vi.fn(async (text: string) => new TextEncoder().encode(text)),
    // The prompted run keeps the mistake, the plain one tidies it: the realistic Whisper split.
    transcribe: vi.fn(async (_audio, _model, _lang, prompt?: string) =>
      prompt ? "Yesterday I go home." : "Yesterday I went home.",
    ),
    // Cuts the learner off on the subordinate clause — the failure the report must surface.
    classifyTurnEnd: vi.fn(async () => ({ complete: true, reason: "complete" as const, mayGoOn: false })),
    // A second look that "helpfully" fixes the learner's grammar: the failure the report must surface.
    repair: vi.fn(async (transcript: string) => transcript.replace("I go", "I went")),
    saveAudio: vi.fn(async (fileName: string) => {
      saved.push(fileName);
    }),
    now: () => {
      clock += 250;
      return clock;
    },
    ...overrides,
  };
}

describe("runVoiceBenchmark", () => {
  it("records one blind-labelled clip per voice, with file names that never name the model", async () => {
    const d = deps();
    const report = await runVoiceBenchmark(plan(), d);

    expect(report.tts.clips.map((c) => c.label).sort()).toEqual(["A", "B"]);
    for (const clip of report.tts.clips) {
      expect(clip.fileName).toMatch(/^tts-en-line-1-[AB]\.mp3$/);
      expect(clip.latencyMs).toBe(250);
    }
    expect(d.saved).toEqual(expect.arrayContaining(["tts-en-line-1-A.mp3", "tts-en-line-1-B.mp3", "stt-en-tense.mp3"]));
  });

  it("reads STT fixtures with the first TTS voice and scores the plain and the prompted run apart", async () => {
    const d = deps();
    const report = await runVoiceBenchmark(plan(), d);

    expect(d.speak).toHaveBeenCalledWith("Yesterday I go home.", { model: "eleven/v4", voice: "Ada" });
    expect(report.stt.summary).toEqual([
      expect.objectContaining({ model: "whisper", prompted: false, kept: 0, tidied: 1 }),
      expect.objectContaining({ model: "whisper", prompted: true, kept: 1, tidied: 0 }),
    ]);
  });

  it("runs the second look over every transcript and counts the mistakes it erased", async () => {
    const d = deps();
    const report = await runVoiceBenchmark(plan({ repair: ["fixer"] }), d);

    expect(d.repair).toHaveBeenCalledWith("Yesterday I go home.", "fixer", "en");
    expect(report.repair.summary).toEqual([
      expect.objectContaining({ model: "fixer", total: 2, erased: 1, recovered: 0, failed: 0 }),
    ]);
    expect(report.repair.results.find((r) => r.before === "kept")).toMatchObject({
      after: "tidied",
      transcript: "Yesterday I went home.",
    });
  });

  it("counts a mis-heard mistake the second look brought back", async () => {
    const d = deps({
      transcribe: vi.fn(async () => "Yesterday eye go home."),
      repair: vi.fn(async () => "Yesterday I go home."),
    });
    const report = await runVoiceBenchmark(plan({ repair: ["fixer"], sttWithPrompt: false }), d);
    expect(report.repair.summary[0]).toMatchObject({ total: 1, erased: 0, recovered: 1 });
  });

  it("skips the second look when no repair model is named", async () => {
    const d = deps();
    const report = await runVoiceBenchmark(plan(), d);
    expect(d.repair).not.toHaveBeenCalled();
    expect(report.repair.results).toEqual([]);
  });

  it("answers plainly unfinished turns by rule and counts the model's early answers as cut-offs", async () => {
    const d = deps();
    const report = await runVoiceBenchmark(plan(), d);

    expect(d.classifyTurnEnd).toHaveBeenCalledTimes(2);
    expect(report.turnEnd.results.find((r) => r.caseId === "rule")?.source).toBe("rule");
    expect(report.turnEnd.summary[0]).toMatchObject({ model: "lite", total: 3, correct: 2, cutOffs: 1 });
  });

  it("keeps going when a call fails, and counts a failed turn-end check as waiting", async () => {
    const d = deps({
      speak: vi.fn(async () => {
        throw new Error("429");
      }),
      classifyTurnEnd: vi.fn(async () => {
        throw new Error("timeout");
      }),
    });
    const report = await runVoiceBenchmark(plan(), d);

    expect(report.tts.clips.every((c) => c.error === "429")).toBe(true);
    expect(report.stt.results.every((r) => r.outcome === "error")).toBe(true);
    expect(report.turnEnd.summary[0]).toMatchObject({ failed: 2, cutOffs: 0, needlessWaits: 1 });
  });

  it("refuses STT without any voice to read the fixtures", async () => {
    await expect(runVoiceBenchmark(plan({ tts: [] }), deps())).rejects.toThrow("STT needs a speaker voice");
  });
});

describe("reports", () => {
  it("prices a 10-minute talk from the per-character rate and flags tidied mistakes", async () => {
    const report = await runVoiceBenchmark(plan(), deps());
    const md = renderMarkdownReport(report, { "eleven/v4": 40 });

    expect(md).toContain("| eleven/v4@Ada | 250 ms | 250 ms | 0 | $0.18 |");
    expect(md).toContain("| google/tts | 250 ms | 250 ms | 0 | — |");
    expect(md).toContain("| whisper | no | 0/1 (0%) | 1 |");
    expect(md).toContain("lite · subordinate: expected unfinished");
    expect(md).not.toContain("Second look");
  });

  it("flags a second look that erased a mistake", async () => {
    const md = renderMarkdownReport(await runVoiceBenchmark(plan({ repair: ["fixer"] }), deps()), {});
    expect(md).toContain("| fixer | 2 | 1 | 0 | 0 | 250 ms |");
    expect(md).toContain("| en-tense | fixer | kept → tidied | Yesterday I go home. → Yesterday I went home. |");
  });

  it("renders a listening page that hides the model until revealed and escapes the text", async () => {
    const report = await runVoiceBenchmark(
      plan({ ttsCases: [{ id: "x", lang: "en", text: "<b>Hi</b> & bye" }], stt: [], turnEnd: [] }),
      deps(),
    );
    const html = renderListeningPage(report);

    expect(html).toContain("&lt;b&gt;Hi&lt;/b&gt; &amp; bye");
    expect(html).toContain('src="audio/tts-x-A.mp3"');
    const visible = html.slice(0, html.indexOf('<script type="application/json"'));
    expect(visible).not.toContain("eleven/v4");
    expect(html).toContain('"voice":"eleven/v4@Ada"');
  });
});
