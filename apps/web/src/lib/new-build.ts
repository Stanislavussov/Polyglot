const BUNDLE = /\/_astro\/[\w.-]+\.(?:js|css)/g;

/**
 * Whether the build saved for the next start differs from the page on screen. A new service worker alone does
 * not mean that: its own code or an icon may have changed, or this page already came from the server.
 * A bundle's name holds the hash of its code and of all it loads, so the page's few bundles stand for the site.
 */
export function bundlesDiffer(savedPage: string, openPage: string): boolean {
  // One way only: an open page also names the parts it has loaded since.
  return (savedPage.match(BUNDLE) ?? []).some((bundle) => !openPage.includes(bundle));
}

export async function newBuildSaved(): Promise<boolean> {
  try {
    // Kept in the order they were made: the last one belongs to the worker that waits.
    const newest = (await caches.keys()).filter((name) => name.startsWith("shell-")).at(-1);
    const page = newest && (await (await caches.open(newest)).match(window.location.pathname));
    return page ? bundlesDiffer(await page.text(), document.documentElement.outerHTML) : false;
  } catch {
    // Saved pages cannot be read: the next start of the app updates it anyway.
    return false;
  }
}
