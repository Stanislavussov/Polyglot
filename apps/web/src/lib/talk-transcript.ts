/** The call's transcript as the browser shows it, rebuilt from the server's stream of events. */

export interface TalkMistake {
  id: number;
  fragment: string;
  correction: string;
  category: string;
  explanation: string;
  example: string;
}

export interface TalkLine {
  turnId: number;
  role: "user" | "assistant";
  text: string;
  mistakes: TalkMistake[];
}

export type TalkEvent =
  | { type: "session"; id: string; lang: string; topic: string | null; voice: string; remainingSec: number | null }
  | { type: "heard"; turnId: number; text: string }
  | { type: "corrected"; turnId: number; text: string }
  | { type: "wait"; reason: string }
  | { type: "may_go_on" }
  | { type: "mistakes"; turnId: number; items: TalkMistake[] }
  | { type: "say"; turnId: number; text: string; audio: string | null }
  | { type: "done"; remainingSec: number | null; wrapUp: boolean }
  | { type: "error"; code: string };

export function applyTalkEvent(lines: readonly TalkLine[], event: TalkEvent): TalkLine[] {
  if (event.type === "heard") {
    const at = lines.findIndex((line) => line.role === "user" && line.turnId === event.turnId);
    // A continuation: the learner's line grows, and a tutor line they talked over is gone.
    if (at >= 0) return [...lines.slice(0, at), { ...lines[at]!, text: event.text, mistakes: [] }];
    return [...lines, { turnId: event.turnId, role: "user", text: event.text, mistakes: [] }];
  }
  if (event.type === "corrected") {
    return lines.map((line) =>
      line.role === "user" && line.turnId === event.turnId ? { ...line, text: event.text, mistakes: [] } : line,
    );
  }
  if (event.type === "mistakes") {
    return lines.map((line) =>
      line.role === "user" && line.turnId === event.turnId ? { ...line, mistakes: event.items } : line,
    );
  }
  if (event.type === "say") {
    const at = lines.findIndex((line) => line.role === "assistant" && line.turnId === event.turnId);
    if (at < 0) return [...lines, { turnId: event.turnId, role: "assistant", text: event.text, mistakes: [] }];
    return lines.map((line, index) => (index === at ? { ...line, text: `${line.text} ${event.text}` } : line));
  }
  return [...lines];
}

/** Drops a tutor line the learner talked over, before the server confirms it with the merged text. */
export function dropLastTutorLine(lines: readonly TalkLine[]): TalkLine[] {
  return lines.at(-1)?.role === "assistant" ? lines.slice(0, -1) : [...lines];
}

export interface TextPart {
  text: string;
  mistake: TalkMistake | null;
}

/** Splits a line into plain text and the stretches a mistake covers, first match each, in order. */
export function markMistakes(text: string, mistakes: readonly TalkMistake[]): TextPart[] {
  const spans = mistakes
    .map((mistake) => ({ mistake, start: text.indexOf(mistake.fragment) }))
    .filter((span) => span.start >= 0 && span.mistake.fragment.length > 0)
    .sort((a, b) => a.start - b.start);
  const parts: TextPart[] = [];
  let at = 0;
  for (const { mistake, start } of spans) {
    if (start < at) continue; // overlaps the previous mark: shown in the list, not twice in the line
    if (start > at) parts.push({ text: text.slice(at, start), mistake: null });
    parts.push({ text: mistake.fragment, mistake });
    at = start + mistake.fragment.length;
  }
  if (at < text.length) parts.push({ text: text.slice(at), mistake: null });
  return parts;
}

/** What the call is waiting on, drawn as the next line: the learner's words, or the tutor's answer. */
export interface TalkWait {
  who: TalkLine["role"];
  label: string;
}
