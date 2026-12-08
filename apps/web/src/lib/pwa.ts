export type InstallMethod = "prompt" | "ios" | "none";

export function installMethod(input: { standalone: boolean; hasPrompt: boolean; appleMobile: boolean }): InstallMethod {
  if (input.standalone) return "none";
  if (input.hasPrompt) return "prompt";
  // Safari never fires beforeinstallprompt: the only way in is Share → Add to Home Screen.
  return input.appleMobile ? "ios" : "none";
}

// iPadOS Safari sends a desktop Mac user agent; only the touch screen gives it away.
export function isAppleMobile(userAgent: string, maxTouchPoints: number): boolean {
  if (/iPhone|iPad|iPod/.test(userAgent)) return true;
  return /Macintosh/.test(userAgent) && maxTouchPoints > 1;
}

const LINK = /https?:\/\/\S+/g;

/** What the share sheet handed to Translate (manifest share_target): the text, without the link a browser adds. */
export function sharedText(params: URLSearchParams): string | null {
  for (const key of ["q", "title"]) {
    const text = (params.get(key) ?? "").replace(LINK, "").trim();
    if (text) return text;
  }
  return null;
}
