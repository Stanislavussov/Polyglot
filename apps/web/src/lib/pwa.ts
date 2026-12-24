// iPadOS Safari sends a desktop Mac user agent; only the touch screen gives it away.
export function isAppleMobile(userAgent: string, maxTouchPoints: number): boolean {
  if (/iPhone|iPad|iPod/.test(userAgent)) return true;
  return /Macintosh/.test(userAgent) && maxTouchPoints > 1;
}

interface RelatedAppsNavigator {
  getInstalledRelatedApps?(): Promise<{ platform: string }[]>;
}

/**
 * Whether this site is already installed as an app on the device. Only Chromium answers, through the manifest's
 * `related_applications`; everywhere else, Safari included, the site cannot know and this says false.
 */
export async function installedHere(browser: RelatedAppsNavigator): Promise<boolean> {
  try {
    const apps = (await browser.getInstalledRelatedApps?.()) ?? [];
    return apps.some((app) => app.platform === "webapp");
  } catch {
    // Chromium rejects outside a top-level page.
    return false;
  }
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

const withSlash = (url: URL): string =>
  `${url.pathname.endsWith("/") ? url.pathname : `${url.pathname}/`}${url.search}`;

/**
 * Where an already open window should go when the app is launched again (launch_handler
 * focus-existing). A plain icon tap brings back the window as it was; a shortcut or a share goes to its page.
 */
export function launchTarget(target: string, current: string, start: string): string | null {
  const wanted = withSlash(new URL(target));
  if (wanted === withSlash(new URL(start)) || wanted === withSlash(new URL(current))) return null;
  return target;
}
