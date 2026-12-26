import type { Screenshots } from "../client/device-ports";
import { fitWithin, smallestSendable } from "../lib/report";

// Mirrors core's ISSUE_SCREENSHOT_MAX_BYTES; the server enforces it.
const MAX_SCREENSHOT_BYTES = 3 * 1024 * 1024;
// Tried in order until one is light enough. A full-HD long edge keeps every UI label readable;
// the second step is for photos of a screen, which stay heavy at the first one.
const COMPRESSION_STEPS = [
  { maxEdge: 1920, quality: 0.8 },
  { maxEdge: 1280, quality: 0.6 },
];
const GOOD_ENOUGH_BYTES = 400 * 1024;

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

async function encode(bitmap: ImageBitmap, step: { maxEdge: number; quality: number }): Promise<Blob | null> {
  const { width, height } = fitWithin(bitmap.width, bitmap.height, step.maxEdge);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return null;
  // JPEG has no transparency: without a backdrop, a transparent PNG would turn black.
  context.fillStyle = "white";
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0, width, height);
  const webp = await toBlob(canvas, "image/webp", step.quality);
  // A browser that cannot write WebP (older Safari) silently hands back a PNG instead.
  if (webp?.type === "image/webp") return webp;
  return toBlob(canvas, "image/jpeg", step.quality);
}

/**
 * Every screenshot is compressed before it is sent: a phone or 4K capture weighs megabytes, which is
 * slow on mobile data and is stored for good. A file the browser cannot decode goes as it is, if allowed.
 */
async function compressed(file: Blob): Promise<Blob> {
  const candidates: Blob[] = [file];
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (bitmap) {
    try {
      for (const step of COMPRESSION_STEPS) {
        const lighter = await encode(bitmap, step);
        if (lighter) candidates.push(lighter);
        if (lighter && lighter.size <= GOOD_ENOUGH_BYTES) break;
      }
    } finally {
      bitmap.close();
    }
  }
  const best = smallestSendable(candidates, MAX_SCREENSHOT_BYTES);
  if (!best) throw new Error("screenshot_unusable");
  return best;
}

async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  // Chunks: spreading megabytes into one String.fromCharCode call overflows the call stack.
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

export const screenshots: Screenshots = {
  async prepare(file) {
    const picture = await compressed(file);
    const url = URL.createObjectURL(picture);
    return { url, base64: () => toBase64(picture), drop: () => URL.revokeObjectURL(url) };
  },
};
