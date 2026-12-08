import type { IssueArea } from "./types";

// Mirror core's ISSUE_AREAS, ISSUE_DESCRIPTION_MAX_LENGTH and ISSUE_SCREENSHOT_MAX_BYTES; the server enforces them.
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
const MAX_SCREENSHOT_BYTES = 3 * 1024 * 1024;
// Sharp enough to read any text on a desktop screenshot, small enough to stay under the byte limit as JPEG.
const MAX_EDGE = 2560;
const SENDABLE = ["image/png", "image/jpeg", "image/webp"];

export function fitWithin(width: number, height: number, maxEdge: number): { width: number; height: number } {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

export function pastedImage(files: File[]): File | null {
  return files.find((file) => file.type.startsWith("image/")) ?? null;
}

async function reencode(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const { width, height } = fitWithin(bitmap.width, bitmap.height, MAX_EDGE);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob || blob.size > MAX_SCREENSHOT_BYTES) throw new Error("screenshot_too_large");
  return blob;
}

/**
 * The picture as it will be sent: kept as is when the server accepts it, otherwise re-drawn as a
 * smaller JPEG — a phone's HEIC photo or a 5K screen capture would be refused as it is.
 */
export async function prepareScreenshot(file: File): Promise<Blob> {
  if (SENDABLE.includes(file.type) && file.size <= MAX_SCREENSHOT_BYTES) return file;
  return reencode(file);
}

export async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  // Chunks: spreading megabytes into one String.fromCharCode call overflows the call stack.
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
