import type {
  ConversationKind,
  ConversationRole,
  ConversationStatus,
  LessonSource,
} from "../../ports/conversation.repository.js";
import type { ConversationConfig } from "../../ports/settings.port.js";
import type { AudienceGroup } from "../../ports/user.repository.js";
import { isUnlimitedRole } from "../entitlements/entitlements.js";

/** One lesson records for at most an hour: what a plan's lesson is priced on. */
export const LESSON_MAX_MIN = 60;

/** `teacher` is the tab or screen track, `me` the microphone beside it, `room` a lone microphone hearing both. */
export const LESSON_CHANNELS = ["teacher", "me", "room"] as const;
export type LessonChannel = (typeof LESSON_CHANNELS)[number];

export const LESSON_SOURCES: readonly LessonSource[] = ["tab", "screen", "mic"];

// A room line is the learner's until the speakers are told apart after the lesson: their lines
// are the ones checked for mistakes, and a teacher's line checked by mistake costs little.
export function roleForChannel(channel: LessonChannel): ConversationRole {
  return channel === "teacher" ? "assistant" : "user";
}

export function channelFits(source: LessonSource | null, channel: LessonChannel): boolean {
  if (source === "mic") return channel === "room";
  if (source === "tab" || source === "screen") return channel !== "room";
  return false;
}

export function acceptsLessonChunks(
  session: { kind: ConversationKind; status: ConversationStatus; startedAt: Date },
  now: Date,
): boolean {
  if (session.kind !== "lesson" || session.status !== "live") return false;
  return now.getTime() - session.startedAt.getTime() <= LESSON_MAX_MIN * 60_000;
}

/** `left`/`limit` null = no monthly cap. */
export type LessonAllowance = { ok: true; left: number | null; limit: number | null } | { ok: false; limit: number };

/**
 * How many more lessons a learner may record this month, from the lessons already recorded. A plan
 * missing from the table gets none: lessons cost transcription, so a plan has them on purpose.
 */
export function checkLessonAllowance(
  subject: { audienceGroup: AudienceGroup; subscriptionPlan: string },
  config: Pick<ConversationConfig, "lessonsPerMonth">,
  recorded: number,
): LessonAllowance {
  if (isUnlimitedRole(subject.audienceGroup)) return { ok: true, left: null, limit: null };
  const limit = config.lessonsPerMonth[subject.subscriptionPlan];
  if (limit === null) return { ok: true, left: null, limit: null };
  const cap = typeof limit === "number" && limit > 0 ? Math.floor(limit) : 0;
  return recorded < cap ? { ok: true, left: cap - recorded, limit: cap } : { ok: false, limit: cap };
}

interface TimedLine {
  id: number;
  offsetMs: number | null;
}

export function lessonOrder<T extends TimedLine>(lines: readonly T[]): T[] {
  return [...lines].sort((a, b) => (a.offsetMs ?? 0) - (b.offsetMs ?? 0) || a.id - b.id);
}

// The two tracks are cut at their own pauses, so the same words can start a second apart.
const OVERLAP_SLACK_MS = 1500;
// Speakers play the teacher back a little quieter and the transcriber drops a word here and there.
const ECHO_SHARED_WORDS = 0.6;
// An echo is about as long as what was played; a "yes" said over a long sentence is the learner's own.
const ECHO_MIN_LENGTH = 0.5;

function words(text: string): string[] {
  return text.toLocaleLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
}

/**
 * The learner's lines that are the teacher's voice picked up by the microphone from the speakers:
 * said at the same moment, mostly the same words, about as long. Those are not the learner speaking.
 */
export function findEchoes(
  lines: readonly (TimedLine & { role: ConversationRole; text: string; durationMs: number | null })[],
): number[] {
  const teacher = lines.filter((l) => l.role === "assistant" && l.offsetMs !== null);
  const echoes: number[] = [];
  for (const mine of lines) {
    if (mine.role !== "user" || mine.offsetMs === null) continue;
    const start = mine.offsetMs;
    const end = start + (mine.durationMs ?? 0);
    const heard = teacher.filter((t) => {
      const tStart = t.offsetMs ?? 0;
      const tEnd = tStart + (t.durationMs ?? 0);
      return start <= tEnd + OVERLAP_SLACK_MS && tStart <= end + OVERLAP_SLACK_MS;
    });
    if (heard.length === 0) continue;
    const said = words(mine.text);
    const played = heard.flatMap((t) => words(t.text));
    if (said.length === 0 || said.length < played.length * ECHO_MIN_LENGTH) continue;
    const playedSet = new Set(played);
    const shared = said.filter((word) => playedSet.has(word)).length;
    if (shared / said.length >= ECHO_SHARED_WORDS) echoes.push(mine.id);
  }
  return echoes;
}
