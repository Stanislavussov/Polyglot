/** Big enough for a full-resolution phone screenshot as PNG; the web page also downsizes before sending. */
export const ISSUE_SCREENSHOT_MAX_BYTES = 3 * 1024 * 1024;

export type ScreenshotMime = "image/png" | "image/jpeg" | "image/webp";

export type ScreenshotCheck = { ok: true; mime: ScreenshotMime } | { ok: false; reason: "not_an_image" | "too_large" };

const startsWith = (bytes: Uint8Array, prefix: number[], offset = 0) =>
  bytes.length >= offset + prefix.length && prefix.every((byte, i) => bytes[offset + i] === byte);

// The type comes from the file's own bytes, never from what the client claims: the admin panel
// serves the file back with this type, and a "picture" that is really HTML or SVG would run there.
function sniff(bytes: Uint8Array): ScreenshotMime | null {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8))
    return "image/webp";
  return null;
}

export function checkScreenshot(bytes: Uint8Array): ScreenshotCheck {
  const mime = sniff(bytes);
  if (!mime) return { ok: false, reason: "not_an_image" };
  if (bytes.length > ISSUE_SCREENSHOT_MAX_BYTES) return { ok: false, reason: "too_large" };
  return { ok: true, mime };
}
