import { errorFields, logEvent } from "../../observability/events.js";
import type { ConversationReview, ConversationRole } from "../../ports/conversation.repository.js";
import type { LearningMistake } from "../../ports/learning-mistake.repository.js";
import {
  type ConversationContext,
  type ConversationDeps,
  checkTurn,
  saveMistakes,
  type TurnMistake,
  transcribe,
} from "../conversation/conversation.service.js";
import { buildConversationReviewPrompt, conversationReviewSchema, trimReview } from "../conversation/review.js";
import { findEchoes, type LessonChannel, lessonOrder, roleForChannel } from "./lesson-rules.js";
import { buildSpeakerPrompt, speakerSchema, teacherTurnIds } from "./speakers.js";

const REVIEW_BUDGET_MS = 30_000;
const SPEAKERS_BUDGET_MS = 30_000;

export interface LessonChunk {
  channel: LessonChannel;
  audio: Uint8Array;
  durationSec: number;
  /** Where the phrase starts, from the start of the recording. */
  offsetMs: number;
}

export interface LessonLine {
  turnId: number;
  role: ConversationRole;
  text: string;
  mistakes: TurnMistake[];
}

/**
 * One phrase from one track, sent while the lesson goes on: transcribed, saved at its place in
 * the recording, and — when it is the learner's — checked for mistakes. Null when nothing was
 * said. Its seconds count whether or not anything was heard: the transcriber was paid for them.
 *
 * The browser sends a phrase again when an answer is lost on a bad connection; a phrase already
 * saved at that place answers as saved, so it is neither paid for nor shown twice.
 */
export async function takeLessonChunk(
  deps: ConversationDeps,
  ctx: ConversationContext,
  chunk: LessonChunk,
): Promise<LessonLine | null> {
  const role = roleForChannel(chunk.channel);
  const offsetMs = Math.max(0, Math.round(chunk.offsetMs));
  const saved = (await deps.conversations.getTurns(ctx.session.id)).find(
    (turn) => turn.role === role && turn.offsetMs === offsetMs,
  );
  if (saved) {
    const mistakes = (await deps.mistakes.listForSession(ctx.session.id, ctx.userId)).filter(
      (m) => m.turnId === saved.id,
    );
    return { turnId: saved.id, role, text: saved.text, mistakes: mistakes.map(toTurnMistake) };
  }
  const text = await transcribe(deps, ctx, chunk.audio);
  await deps.conversations.addSpeech(ctx.session.id, Math.ceil(chunk.durationSec));
  if (!text) return null;
  const turn = await deps.conversations.appendTurn({
    sessionId: ctx.session.id,
    role,
    text,
    offsetMs,
    durationMs: Math.round(chunk.durationSec * 1000),
  });
  let mistakes: TurnMistake[] = [];
  if (role === "user") {
    // A failed check costs the line its marks, never the line itself.
    try {
      mistakes = await saveMistakes(deps, ctx, turn, await checkTurn(deps, ctx, text));
    } catch (err) {
      logEvent("lesson.check_failed", errorFields(err), "warn");
    }
  }
  return { turnId: turn.id, role, text, mistakes };
}

function toTurnMistake(m: LearningMistake): TurnMistake {
  return {
    id: m.id,
    fragment: m.fragment,
    correction: m.correction,
    category: m.category,
    explanation: m.explanation,
    example: m.example,
  };
}

async function dropTurns(deps: ConversationDeps, turnIds: readonly number[]): Promise<void> {
  for (const id of turnIds) {
    await deps.mistakes.deleteForTurn(id);
    await deps.conversations.deleteTurn(id);
  }
}

/** A lone microphone heard both people: the teacher's lines are found and their mistake marks removed. */
async function tellSpeakersApart(deps: ConversationDeps, ctx: ConversationContext): Promise<void> {
  const turns = lessonOrder(await deps.conversations.getTurns(ctx.session.id));
  if (turns.length === 0) return;
  try {
    const result = await deps.ai.generateObject(
      buildSpeakerPrompt({ lines: turns.map((t) => t.text), lang: ctx.session.lang, nativeLang: ctx.nativeLang }),
      speakerSchema,
      ctx.reviewModel,
      { userId: ctx.userId, budgetMs: SPEAKERS_BUDGET_MS, temperature: 0 },
    );
    const teacher = teacherTurnIds(
      turns.map((t) => t.id),
      result.teacherLines,
    );
    for (const id of teacher) {
      await deps.conversations.updateTurnRole(id, "assistant");
      await deps.mistakes.deleteForTurn(id);
    }
  } catch (err) {
    // Every line stays the learner's: a review of a few extra lines beats no review.
    logEvent("lesson.speakers_failed", errorFields(err), "warn");
  }
}

/**
 * Ends the recording and writes its review: speakers are told apart (one microphone), the
 * teacher's voice the learner's microphone picked up is dropped (two tracks), then the review.
 * A lesson where the learner never spoke is closed without one.
 */
export async function finishLesson(
  deps: ConversationDeps,
  ctx: ConversationContext,
): Promise<ConversationReview | null> {
  if (ctx.session.status === "reviewed") return ctx.session.review;
  if (ctx.session.source === "mic") await tellSpeakersApart(deps, ctx);
  else await dropTurns(deps, findEchoes(await deps.conversations.getTurns(ctx.session.id)));

  const [turns, mistakes] = await Promise.all([
    deps.conversations.getTurns(ctx.session.id).then(lessonOrder),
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
        setting: "lesson",
      }),
      conversationReviewSchema,
      ctx.reviewModel,
      { userId: ctx.userId, budgetMs: REVIEW_BUDGET_MS },
    ),
  );
  await deps.conversations.finish(ctx.session.id, { status: "reviewed", review });
  return review;
}
