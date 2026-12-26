import type { IssueArea } from "./types";

// Mirror core's ISSUE_AREAS and ISSUE_DESCRIPTION_MAX_LENGTH; the server enforces them.
export const ISSUE_AREAS: IssueArea[] = [
  "translation",
  "dictionary",
  "review",
  "learning",
  "notifications",
  "plan",
  "account",
  "other",
];
export const MAX_DESCRIPTION_LENGTH = 4000;
const SENDABLE = ["image/png", "image/jpeg", "image/webp"];

export function fitWithin(width: number, height: number, maxEdge: number): { width: number; height: number } {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

export function pastedImage(files: File[]): File | null {
  return files.find((file) => file.type.startsWith("image/")) ?? null;
}

/** The lightest version the server accepts; the original stays in the running, since a flat PNG can beat any re-encoding. */
export function smallestSendable(candidates: Blob[], maxBytes: number): Blob | null {
  const sendable = candidates.filter((blob) => SENDABLE.includes(blob.type) && blob.size <= maxBytes);
  return sendable.reduce<Blob | null>((best, blob) => (best === null || blob.size < best.size ? blob : best), null);
}
