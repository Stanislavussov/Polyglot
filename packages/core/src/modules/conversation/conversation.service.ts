import { errorFields, logEvent } from "../../observability/events.js";
import type { AIPort, ChatMessage } from "../../ports/ai.port.js";
import type {
  ConversationRepository,
  ConversationReview,
  ConversationSession,
  ConversationTurn,
} from "../../ports/conversation.repository.js";
import type { LearningMistake, LearningMistakeRepository } from "../../ports/learning-mistake.repository.js";
import type { ConversationConfig } from "../../ports/settings.port.js";
import { buildAiFailover } from "../../shared/ai-model.js";
import { shouldWrapUp } from "./minutes.js";
import { buildMistakeVerifyPrompt, keepConfirmed, mistakeVerdictsSchema } from "./mistake-verify.js";
import { buildOralCheckPrompt, keepLocatableIssues, type OralIssue, oralCheckSchema } from "./oral-check.js";
import { buildConversationReviewPrompt, conversationReviewSchema, trimReview } from "./review.js";
import { createSentenceFeed } from "./sentence-feed.js";
import { estimateSpeechSec, stripStressMarks } from "./speech-text.js";
import { applyRepairs, buildTranscriptRepairPrompt, isHintEcho, transcriptRepairSchema } from "./transcript-repair.js";
import { buildTurnEndPrompt, plainlyUnfinished, type TurnEndReason, turnEndSchema } from "./turn-end.js";
import { buildTutorSystemPrompt, HELP_CUE, OPENING_CUE, WRAP_UP_CUE } from "./tutor.prompt.js";
import { tutorVoice } from "./tutor-voice.js";

/** The hint every transcription carries: a tidied transcript hides exactly what the tutor must show. */
export const VERBATIM_TRANSCRIPTION_PROMPT =
  "Transcribe exactly what the speaker says, word for word. The speaker is a language learner: keep every grammar mistake, wrong ending and wrong word order as spoken. Never correct the speaker.";

// Enough context for a coherent chat, small enough to keep the reply fast and cheap.
const HISTORY_TURNS = 24;
const REPLY_MAX_TOKENS = 220;
const REPLY_BUDGET_MS = 15_000;
const CHECK_BUDGET_MS = 8_000;
const VERIFY_BUDGET_MS = 12_000;
// The reply is drafted on the raw transcript while the second look runs; a slow look only delays
// the rare turn it changes, but it still gets little time.
const REPAIR_BUDGET_MS = 2_500;
// Lines of the call the second look reads: names said a few turns ago come back.
const REPAIR_CONTEXT_TURNS = 6;
const REVIEW_BUDGET_MS = 30_000;
// Voicing the first sentence takes about this long anyway, so the wait is free; a check slower
// than this lands after the voice instead of delaying it.
const CHECK_GRACE_MS = 400;
// A transcriber that refused the hint keeps refusing it; asking again every turn doubles the
// requests. Forgotten after a while in case the provider starts taking it.
const HINT_REFUSAL_MEMORY_MS = 60 * 60_000;

export interface ConversationDeps {
  ai: Pick<AIPort, "transcribe" | "generateChat" | "generateObject" | "generateSpeech">;
  conversations: ConversationRepository;
  mistakes: LearningMistakeRepository;
}

export interface ConversationContext {
  session: ConversationSession;
  userId: number;
  nativeLang: string;
  interfaceLang: string;
  level?: string;
  config: ConversationConfig;
  chatModel: string;
  reviewModel: string;
  fallbackModel: string | null;
  /** Seconds left this month before the turn; null = no cap. */
  remainingSec: number | null;
}

export interface TurnMistake {
  id: number;
  fragment: string;
  correction: string;
  category: string;
  explanation: string;
  example: string;
}

export type ConversationEvent =
  | { type: "heard"; turnId: number; text: string }
  | { type: "wait"; reason: TurnEndReason | "silence" }
  | { type: "mistakes"; turnId: number; items: TurnMistake[] }
  | { type: "say"; turnId: number; text: string; audio: Uint8Array | null }
  | { type: "done"; remainingSec: number | null; wrapUp: boolean };

export type Emit = (event: ConversationEvent) => void;

export interface LearnerAudio {
  audio: Uint8Array;
  durationSec: number;
  /**
   * Append to the learner's last turn instead of starting one: after a "wait", or when the
   * learner spoke again within a second of the tutor starting (the tutor's line is dropped).
   */
  merge: boolean;
  /** The learner pressed "I'm done": skip the end-of-turn check. */
  final: boolean;
}

function toMistake(m: LearningMistake): TurnMistake {
  return {
    id: m.id,
    fragment: m.fragment,
    correction: m.correction,
    category: m.category,
    explanation: m.explanation,
    example: m.example,
  };
}

function remainingAfter(ctx: ConversationContext, spentSec: number): number | null {
  return ctx.remainingSec === null ? null : Math.max(0, ctx.remainingSec - spentSec);
}

async function chatMessages(deps: ConversationDeps, ctx: ConversationContext, cue?: string): Promise<ChatMessage[]> {
  const turns = await deps.conversations.getTurns(ctx.session.id);
  const system = buildTutorSystemPrompt({
    lang: ctx.session.lang,
    nativeLang: ctx.nativeLang,
    ...(ctx.level ? { level: ctx.level } : {}),
    topic: ctx.session.topic,
    tone: ctx.session.tone,
  });
  return [
    { role: "system", content: system },
    ...turns.slice(-HISTORY_TURNS).map((turn): ChatMessage => ({ role: turn.role, content: turn.text })),
    ...(cue ? [{ role: "user" as const, content: cue }] : []),
  ];
}

async function generateReply(
  deps: ConversationDeps,
  ctx: ConversationContext,
  cue: string | undefined,
  onText: (soFar: string) => void,
): Promise<string> {
  const messages = await chatMessages(deps, ctx, cue);
  const failover = buildAiFailover(REPLY_BUDGET_MS, ctx.fallbackModel);
  return (
    await deps.ai.generateChat(messages, ctx.chatModel, {
      maxTokens: REPLY_MAX_TOKENS,
      userId: ctx.userId,
      budgetMs: REPLY_BUDGET_MS,
      onText: (soFar) => onText(soFar.trimStart()),
      ...(failover ? { failover } : {}),
    })
  ).trim();
}

interface Draft {
  reply: Promise<string>;
  /** The reply's sentences as they are written; ends when the reply is finished or has failed. */
  sentences(): AsyncGenerator<string>;
  /** A fallback model started the reply over after its opening had been voiced. */
  replaced(): boolean;
}

function draftReply(deps: ConversationDeps, ctx: ConversationContext, cue?: string): Draft {
  const feed = createSentenceFeed();
  const ready: string[] = [];
  let finished = false;
  let wake = (): void => undefined;
  const push = (sentences: string[]) => {
    ready.push(...sentences);
    wake();
  };
  const reply = generateReply(deps, ctx, cue, (soFar) => push(feed.take(soFar)))
    .then((text) => {
      push(feed.finish(text));
      return text;
    })
    .finally(() => {
      finished = true;
      wake();
    });
  // A draft may be dropped when the learner turns out not to be done: never unhandled.
  reply.catch(() => undefined);
  return {
    reply,
    replaced: feed.replaced,
    async *sentences() {
      for (let next = 0; ; ) {
        while (next < ready.length) yield ready[next++] ?? "";
        if (finished) return;
        await new Promise<void>((resolve) => {
          wake = resolve;
        });
      }
    },
  };
}

/** One voiced sentence; a failed sentence still shows as text. */
function voice(deps: ConversationDeps, ctx: ConversationContext, sentence: string): Promise<Uint8Array | null> {
  const { config } = ctx;
  const chosen = tutorVoice(config, ctx.session.lang, ctx.session.voice);
  const voiced = (modelId: string, as: string) =>
    deps.ai
      .generateSpeech({
        text: config.ttsStressMarks ? sentence : stripStressMarks(sentence),
        modelId,
        voice: as,
        userId: ctx.userId,
      })
      .then((speech) => speech.bytes);
  return voiced(chosen.modelId, chosen.voice)
    .catch((err: unknown) => {
      if (!config.ttsFallbackModelId) throw err;
      return voiced(config.ttsFallbackModelId, config.ttsFallbackVoice);
    })
    .catch(() => null);
}

/**
 * Voices the reply sentence by sentence while it is still being written, in order. `before`
 * (the mistake check) gets a short head start on the first sentence, spent while it is voiced.
 */
async function tutorSays(
  deps: ConversationDeps,
  ctx: ConversationContext,
  draft: Draft,
  spentSec: number,
  emit: Emit,
  before?: Promise<unknown>,
): Promise<void> {
  const grace = before
    ? Promise.race([before, new Promise((resolve) => setTimeout(resolve, CHECK_GRACE_MS))])
    : Promise.resolve();
  const spoken: string[] = [];
  let turn: ConversationTurn | undefined;
  let said: Promise<void> = Promise.resolve();
  for await (const sentence of draft.sentences()) {
    // Voicing is the slow part: it starts before the line is saved, not after.
    const audio = voice(deps, ctx, sentence);
    turn ??= await deps.conversations.appendTurn({ sessionId: ctx.session.id, role: "assistant", text: sentence });
    spoken.push(sentence);
    const turnId = turn.id;
    said = said.then(async () => {
      await grace;
      emit({ type: "say", turnId, text: sentence, audio: await audio });
    });
  }
  await said;
  // Nothing was voiced: a failed reply fails the turn, as it would have without streaming.
  const full = turn ? await draft.reply.catch(() => null) : await draft.reply;
  // A reply that broke off, or was started over by the fallback model, is what the learner heard.
  const text = full === null || draft.replaced() ? spoken.join(" ") : full;
  if (!turn) await deps.conversations.appendTurn({ sessionId: ctx.session.id, role: "assistant", text });
  else if (text !== turn.text) await deps.conversations.updateTurnText(turn.id, text);
  const tutorSec = estimateSpeechSec(text);
  await deps.conversations.addSpeech(ctx.session.id, spentSec + tutorSec);
  const remainingSec = remainingAfter(ctx, spentSec + tutorSec);
  emit({
    type: "done",
    remainingSec,
    wrapUp: shouldWrapUp({
      remainingSec,
      sessionSpeechSec: ctx.session.speechSec + spentSec + tutorSec,
      maxSessionMin: ctx.config.maxSessionMin,
    }),
  });
}

function wrapUpCue(ctx: ConversationContext, spentSec: number): string | undefined {
  const wrap = shouldWrapUp({
    remainingSec: remainingAfter(ctx, spentSec),
    sessionSpeechSec: ctx.session.speechSec + spentSec,
    maxSessionMin: ctx.config.maxSessionMin,
  });
  return wrap ? WRAP_UP_CUE : undefined;
}

/** The tutor opens the call: a greeting and a first question, voiced. */
export async function openConversation(deps: ConversationDeps, ctx: ConversationContext, emit: Emit): Promise<void> {
  await tutorSays(deps, ctx, draftReply(deps, ctx, OPENING_CUE), 0, emit);
}

/** The learner went quiet mid-sentence: the tutor offers a word or two ways to go on. */
export async function offerHelp(deps: ConversationDeps, ctx: ConversationContext, emit: Emit): Promise<void> {
  await tutorSays(deps, ctx, draftReply(deps, ctx, HELP_CUE), 0, emit);
}

export async function checkTurn(deps: ConversationDeps, ctx: ConversationContext, text: string): Promise<OralIssue[]> {
  const result = await deps.ai.generateObject(
    buildOralCheckPrompt({
      utterance: text,
      lang: ctx.session.lang,
      ...(ctx.level ? { level: ctx.level } : {}),
      interfaceLang: ctx.interfaceLang,
    }),
    oralCheckSchema,
    ctx.config.checkModelId,
    { userId: ctx.userId, budgetMs: CHECK_BUDGET_MS, temperature: 0 },
  );
  return confirmIssues(deps, ctx, text, keepLocatableIssues(text, result.errors));
}

/**
 * The check runs on a cheap model on every turn, and that model accuses correct sentences; a
 * stronger one confirms what it found. Unconfirmed reports are dropped, also when the second look
 * fails: a missed mistake costs less than practising a made-up one.
 */
async function confirmIssues(
  deps: ConversationDeps,
  ctx: ConversationContext,
  text: string,
  issues: OralIssue[],
): Promise<OralIssue[]> {
  if (issues.length === 0) return [];
  const startedAt = Date.now();
  const finish = (outcome: "checked" | "failed", confirmed: OralIssue[], detail: Record<string, unknown> = {}) => {
    logEvent(
      "conversation.mistake_verify",
      {
        outcome,
        lang: ctx.session.lang,
        reported: issues.length,
        confirmed: confirmed.length,
        ms: Date.now() - startedAt,
        ...detail,
      },
      outcome === "failed" ? "warn" : "info",
    );
    return confirmed;
  };
  try {
    const verdicts = await deps.ai.generateObject(
      buildMistakeVerifyPrompt({ utterance: text, lang: ctx.session.lang, issues }),
      mistakeVerdictsSchema,
      ctx.reviewModel,
      {
        userId: ctx.userId,
        budgetMs: VERIFY_BUDGET_MS,
        temperature: 0,
        failover: buildAiFailover(VERIFY_BUDGET_MS, ctx.fallbackModel),
      },
    );
    return finish("checked", keepConfirmed(issues, verdicts));
  } catch (err) {
    return finish("failed", [], errorFields(err));
  }
}

export async function saveMistakes(
  deps: ConversationDeps,
  ctx: ConversationContext,
  turn: Pick<ConversationTurn, "id" | "text">,
  issues: OralIssue[],
): Promise<TurnMistake[]> {
  if (issues.length === 0) return [];
  const saved = await deps.mistakes.addMany(
    issues.map((issue) => ({
      userId: ctx.userId,
      source: "conversation" as const,
      sessionId: ctx.session.id,
      turnId: turn.id,
      lang: ctx.session.lang,
      context: turn.text,
      ...issue,
    })),
  );
  return saved.map(toMistake);
}

/**
 * Check and reply start together; the mistakes are emitted as soon as they are known — before
 * the voice where the check is quick — and a failed check never blocks the reply.
 */
async function answer(
  deps: ConversationDeps,
  ctx: ConversationContext,
  turn: ConversationTurn,
  spentSec: number,
  started: { draft: Draft; check: Promise<OralIssue[]> },
  emit: Emit,
): Promise<void> {
  const delivered = started.check
    .then((issues) => saveMistakes(deps, ctx, turn, issues))
    .then((items) => emit({ type: "mistakes", turnId: turn.id, items }))
    .catch(() => emit({ type: "mistakes", turnId: turn.id, items: [] }));
  await tutorSays(deps, ctx, started.draft, spentSec, emit, delivered);
  await delivered;
}

function start(deps: ConversationDeps, ctx: ConversationContext, text: string, spentSec: number) {
  const draft = draftReply(deps, ctx, wrapUpCue(ctx, spentSec));
  const check = checkTurn(deps, ctx, text);
  // Speculative work may be dropped when the learner turns out not to be done: never unhandled.
  check.catch(() => undefined);
  return { draft, check };
}

function lastTutorLine(turns: readonly ConversationTurn[]): string | undefined {
  return [...turns].reverse().find((t) => t.role === "assistant")?.text;
}

async function modelSaysFinished(
  deps: ConversationDeps,
  ctx: ConversationContext,
  text: string,
  turns: ConversationTurn[],
) {
  const tutorLine = lastTutorLine(turns);
  try {
    const verdict = await deps.ai.generateObject(
      buildTurnEndPrompt({ utterance: text, lang: ctx.session.lang, ...(tutorLine ? { tutorLine } : {}) }),
      turnEndSchema,
      ctx.config.checkModelId,
      { userId: ctx.userId, budgetMs: CHECK_BUDGET_MS, maxTokens: 60, temperature: 0 },
    );
    return { finished: verdict.complete, reason: verdict.reason } as const;
  } catch {
    // The pre-check found nothing and the learner was already silent past the pause: answering
    // beats a call that freezes whenever the check model is down.
    return { finished: true, reason: "complete" } as const;
  }
}

const hintRefusedUntil = new Map<string, number>();

export function forgetRefusedHints(): void {
  hintRefusedUntil.clear();
}

// A timeout or an outage says nothing about the hint; a "bad request" does.
function refusesHint(err: unknown): boolean {
  return err instanceof Error && /\b(400|415|422)\b/.test(err.message);
}

export async function transcribe(deps: ConversationDeps, ctx: ConversationContext, audio: Uint8Array): Promise<string> {
  const request = {
    audio,
    format: "wav" as const,
    modelId: ctx.config.sttModelByLang[ctx.session.lang] ?? ctx.config.sttModelId,
    language: ctx.session.lang,
    userId: ctx.userId,
  };
  if ((hintRefusedUntil.get(request.modelId) ?? 0) < Date.now()) {
    try {
      const text = (await deps.ai.transcribe({ ...request, prompt: VERBATIM_TRANSCRIPTION_PROMPT })).text.trim();
      return isHintEcho(text, VERBATIM_TRANSCRIPTION_PROMPT) ? "" : text;
    } catch (err) {
      // Not every transcriber on OpenRouter takes a prompt; a plain transcript beats a dead call.
      if (refusesHint(err)) hintRefusedUntil.set(request.modelId, Date.now() + HINT_REFUSAL_MEMORY_MS);
    }
  }
  try {
    return (await deps.ai.transcribe(request)).text.trim();
  } catch (err) {
    const fallback = ctx.config.sttFallbackModelId;
    if (!fallback || fallback === request.modelId) throw err;
    return (
      await deps.ai.transcribe({ ...request, modelId: fallback, prompt: VERBATIM_TRANSCRIPTION_PROMPT })
    ).text.trim();
  }
}

/**
 * A second model lists the words the recogniser mis-heard (names above all); applyRepairs keeps
 * only those that cannot be the learner's own mistake. Any failure leaves the transcript as heard.
 */
async function repairTranscript(
  deps: ConversationDeps,
  ctx: ConversationContext,
  heard: string,
  context: { turns: readonly ConversationTurn[]; tutorLine?: string; soFar?: string },
): Promise<string> {
  const modelId = ctx.config.repairModelId.trim();
  if (!modelId || !heard) return heard;
  const startedAt = Date.now();
  const outcome = (name: "kept" | "repaired" | "refused" | "failed", detail: Record<string, unknown> = {}) =>
    logEvent("conversation.transcript_repair", {
      outcome: name,
      lang: ctx.session.lang,
      ms: Date.now() - startedAt,
      ...detail,
    });
  try {
    const result = await deps.ai.generateObject(
      buildTranscriptRepairPrompt({
        heard,
        lang: ctx.session.lang,
        nativeLang: ctx.nativeLang,
        topic: ctx.session.topic,
        recent: context.turns.slice(-REPAIR_CONTEXT_TURNS),
        ...(context.tutorLine ? { tutorLine: context.tutorLine } : {}),
        ...(context.soFar ? { soFar: context.soFar } : {}),
      }),
      transcriptRepairSchema,
      modelId,
      { userId: ctx.userId, budgetMs: REPAIR_BUDGET_MS, temperature: 0 },
    );
    const repair = applyRepairs(heard, result.fixes);
    const detail = {
      kinds: repair.applied.map((fix) => fix.kind),
      refusedFor: repair.refused.map((r) => r.reason),
    };
    outcome(repair.applied.length > 0 ? "repaired" : repair.refused.length > 0 ? "refused" : "kept", detail);
    return repair.text;
  } catch {
    outcome("failed");
    return heard;
  }
}

type ReplyPlan =
  | { wait: TurnEndReason }
  | { started: ReturnType<typeof start>; verdict: Promise<{ finished: boolean; reason: TurnEndReason }> | null };

/** Everything that decides and drafts the answer to the turn as it now reads, started at once. */
function planReply(
  deps: ConversationDeps,
  ctx: ConversationContext,
  input: LearnerAudio,
  text: string,
  earlier: ConversationTurn[],
  spentSec: number,
): ReplyPlan {
  const rule = input.final ? null : plainlyUnfinished(text, ctx.session.lang);
  if (rule) return { wait: rule };
  // The reply is drafted while the model decides whether the learner is done, so a finished
  // turn costs no extra pause; an unfinished one only wastes a draft.
  return {
    started: start(deps, ctx, text, spentSec),
    verdict: input.final ? null : modelSaysFinished(deps, ctx, text, earlier),
  };
}

/**
 * One chunk of learner speech: transcribe it, add it to their turn, and either wait for the
 * rest of the thought or answer. Learner seconds are metered whether or not the tutor answers.
 *
 * The transcript is shown and answered at once; the second look runs alongside. Most turns need
 * no repair, so the learner never waits for it; when it does change a word, the line is
 * re-shown and the draft started on the old words is dropped for one on the new.
 */
export async function takeLearnerTurn(
  deps: ConversationDeps,
  ctx: ConversationContext,
  input: LearnerAudio,
  emit: Emit,
): Promise<void> {
  const raw = await transcribe(deps, ctx, input.audio);
  const spentSec = Math.ceil(input.durationSec);

  let turns = await deps.conversations.getTurns(ctx.session.id);
  // The tutor's line the learner talked over is dropped: they never heard it out.
  const talkedOver = input.merge ? turns.at(-1) : undefined;
  if (talkedOver?.role === "assistant") {
    await deps.conversations.deleteTurn(talkedOver.id);
    turns = turns.slice(0, -1);
  }
  const last = input.merge ? turns.at(-1) : undefined;
  const previous = last?.role === "user" ? last : undefined;
  const tutorLine = lastTutorLine(turns);
  const repairing = repairTranscript(deps, ctx, raw, {
    turns: previous ? turns.slice(0, -1) : turns,
    ...(tutorLine ? { tutorLine } : {}),
    ...(previous ? { soFar: previous.text } : {}),
  });
  const withEarlier = (part: string) => (previous ? (part ? `${previous.text} ${part}` : previous.text) : part);

  let turn: ConversationTurn;
  if (previous) {
    const text = withEarlier(raw);
    await deps.conversations.updateTurnText(previous.id, text);
    await deps.mistakes.deleteForTurn(previous.id);
    turn = { ...previous, text };
    turns[turns.length - 1] = turn;
  } else {
    if (!raw) {
      await deps.conversations.addSpeech(ctx.session.id, spentSec);
      emit({ type: "wait", reason: "silence" });
      return;
    }
    turn = await deps.conversations.appendTurn({ sessionId: ctx.session.id, role: "user", text: raw });
    turns = [...turns, turn];
  }
  emit({ type: "heard", turnId: turn.id, text: turn.text });

  let plan = planReply(deps, ctx, input, turn.text, turns.slice(0, -1), spentSec);
  const repaired = await repairing;
  if (repaired !== raw) {
    const text = withEarlier(repaired);
    await deps.conversations.updateTurnText(turn.id, text);
    turn = { ...turn, text };
    turns[turns.length - 1] = turn;
    emit({ type: "heard", turnId: turn.id, text });
    plan = planReply(deps, ctx, input, text, turns.slice(0, -1), spentSec);
  }

  if ("wait" in plan) {
    await deps.conversations.addSpeech(ctx.session.id, spentSec);
    emit({ type: "wait", reason: plan.wait });
    return;
  }
  const verdict = plan.verdict ? await plan.verdict : null;
  if (verdict && !verdict.finished) {
    await deps.conversations.addSpeech(ctx.session.id, spentSec);
    emit({ type: "wait", reason: verdict.reason });
    return;
  }
  await answer(deps, ctx, turn, spentSec, plan.started, emit);
}

/** "I'm done" after a wait, or a retry after a failed reply: answer the learner's last turn as it stands. */
export async function answerLastTurn(deps: ConversationDeps, ctx: ConversationContext, emit: Emit): Promise<boolean> {
  const turns = await deps.conversations.getTurns(ctx.session.id);
  const last = turns.at(-1);
  if (last?.role !== "user") return false;
  await deps.mistakes.deleteForTurn(last.id);
  await answer(deps, ctx, last, 0, start(deps, ctx, last.text, 0), emit);
  return true;
}

/** Ends the call and writes its review. A talk with no learner turn is closed without one. */
export async function finishConversation(
  deps: ConversationDeps,
  ctx: ConversationContext,
): Promise<ConversationReview | null> {
  if (ctx.session.status === "reviewed") return ctx.session.review;
  const [turns, mistakes] = await Promise.all([
    deps.conversations.getTurns(ctx.session.id),
    deps.mistakes.listForSession(ctx.session.id, ctx.userId),
  ]);
  if (!turns.some((turn) => turn.role === "user")) {
    await deps.conversations.finish(ctx.session.id, { status: "ended", review: null });
    return null;
  }
  const review = trimReview(
    await deps.ai.generateObject(
      buildConversationReviewPrompt({
        turns,
        mistakes,
        lang: ctx.session.lang,
        nativeLang: ctx.nativeLang,
        interfaceLang: ctx.interfaceLang,
        ...(ctx.level ? { level: ctx.level } : {}),
      }),
      conversationReviewSchema,
      ctx.reviewModel,
      { userId: ctx.userId, budgetMs: REVIEW_BUDGET_MS },
    ),
  );
  await deps.conversations.finish(ctx.session.id, { status: "reviewed", review });
  return review;
}
