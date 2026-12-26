interface LaunchQueue {
  setConsumer(consumer: (params: { targetURL?: string }) => void): void;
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

/**
 * launch_handler focus-existing brings an open window to the front instead of opening another one; the launch's own
 * address (a shortcut, a shared word) arrives here and is ours to open.
 */
export function followLaunches(): void {
  (globalThis as { launchQueue?: LaunchQueue }).launchQueue?.setConsumer(({ targetURL }) => {
    const start = new URL("/translate/", window.location.origin).href;
    const target = targetURL ? launchTarget(targetURL, window.location.href, start) : null;
    if (target) window.location.assign(target);
  });
}
