import type { MentorTurn } from "../lib/types";
import type { DeviceStorage } from "./ports";

export interface MentorThread {
  id: string;
  title: string;
  updatedAt: number;
  turns: MentorTurn[];
}

const KEY = "polyglot.mentor.threads";
// Enough history to come back to a topic; the server reads only the last window anyway.
const MAX_THREADS = 20;
const MAX_TURNS = 40;
const TITLE_LENGTH = 60;

/** Threads live on the device: the server's mentor_messages rows are keyed by Telegram ids. */
export function loadThreads(storage: DeviceStorage): MentorThread[] {
  try {
    const parsed: unknown = JSON.parse(storage.get(KEY) ?? "[]");
    return Array.isArray(parsed) ? (parsed as MentorThread[]) : [];
  } catch {
    return [];
  }
}

/** A full or blocked storage loses only the history, never the conversation on screen. */
function persist(storage: DeviceStorage, threads: MentorThread[]): MentorThread[] {
  storage.set(KEY, JSON.stringify(threads));
  return threads;
}

export function saveThread(storage: DeviceStorage, threads: MentorThread[], thread: MentorThread): MentorThread[] {
  const trimmed = { ...thread, turns: thread.turns.slice(-MAX_TURNS) };
  return persist(storage, [trimmed, ...threads.filter((other) => other.id !== thread.id)].slice(0, MAX_THREADS));
}

export function forgetThread(storage: DeviceStorage, threads: MentorThread[], id: string): MentorThread[] {
  return persist(
    storage,
    threads.filter((thread) => thread.id !== id),
  );
}

export function newThread(id: string, firstQuestion: string): MentorThread {
  const title = firstQuestion.length > TITLE_LENGTH ? `${firstQuestion.slice(0, TITLE_LENGTH)}…` : firstQuestion;
  return { id, title, updatedAt: Date.now(), turns: [] };
}
