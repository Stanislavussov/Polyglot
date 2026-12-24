// The app shell (every page and its scripts) is precached per build, so the installed app opens
// instantly and offline. The API is never cached: answers are personal and must stay fresh.

// Replaced at build by scripts/service-worker.ts with { version, precache }; null in dev,
// where caching would serve stale Vite modules, so the worker then only handles push.
const BUILD = null;

const SHELL_PREFIX = "shell-";
const SHELL = BUILD ? `${SHELL_PREFIX}${BUILD.version}` : null;
// Content-hashed files (flags, fonts) never change under one URL, so they outlive a version.
const RUNTIME = "runtime-v1";
const FONT_HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com"];

self.addEventListener("install", (event) => {
  if (!SHELL) return;
  event.waitUntil(
    (async () => {
      await (await caches.open(SHELL)).addAll(BUILD.precache);
      // No skipWaiting elsewhere: an open page may still load chunks of its own version. The page
      // offers "Update" and sends SKIP_WAITING; closing every window updates too.
      if (self.registration.active && (await onlySignInOpen())) {
        reloadSignIn = true;
        self.skipWaiting();
      }
    })(),
  );
});

// The sign-in page has no "Update" to press, so an installed app kept showing an old one whose way in was broken.
// Nothing is lost by reloading it: a sign-in waiting for the bot is picked up again.
let reloadSignIn = false;

const signInWindows = async () => {
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  return { windows, signIn: windows.filter((client) => /^\/login\/?$/.test(new URL(client.url).pathname)) };
};

async function onlySignInOpen() {
  const { windows, signIn } = await signInWindows();
  return windows.length > 0 && signIn.length === windows.length;
}

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names.filter((name) => name.startsWith(SHELL_PREFIX) && name !== SHELL).map((name) => caches.delete(name)),
      );
      await pruneRuntime();
      await self.clients.claim();
      if (!reloadSignIn) return;
      const { signIn } = await signInWindows();
      // Not awaited: the reload itself waits for this activation to finish.
      for (const client of signIn) client.navigate(client.url).catch(() => undefined);
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

// Build chunks of past versions piled up in the runtime cache for ever (each deploy adds a set): once the new
// version is active no page can ask for them, so they go; the current build's own chunks refill on demand.
async function pruneRuntime() {
  if (!BUILD) return;
  const current = new Set(BUILD.precache.map((path) => new URL(path, self.location.origin).href));
  const runtime = await caches.open(RUNTIME);
  const requests = await runtime.keys();
  await Promise.all(
    requests
      .filter((request) => new URL(request.url).pathname.startsWith("/_astro/") && !current.has(request.url))
      .map((request) => runtime.delete(request)),
  );
}

/** Which strategy answers a request; null leaves it to the network untouched. */
function strategyFor(request) {
  if (!SHELL || request.method !== "GET") return null;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return FONT_HOSTS.includes(url.hostname) ? "runtime" : null;
  if (url.pathname.startsWith("/api/") || url.pathname === "/sw.js") return null;
  if (request.mode === "navigate") return "page";
  if (url.pathname.startsWith("/_astro/")) return "immutable";
  // The photo reader: megabytes under a versioned path; "runtime" would download them again at every use.
  if (url.pathname.startsWith("/ocr/")) return "immutable";
  return "runtime";
}

// Astro writes /translate/index.html; a link may say /translate or /translate/?q=word.
function pageKey(url) {
  const path = url.pathname.endsWith("/") || url.pathname.includes(".") ? url.pathname : `${url.pathname}/`;
  return new URL(path, self.location.origin).href;
}

async function page(request) {
  const shell = await caches.open(SHELL);
  const cached = await shell.match(pageKey(new URL(request.url)));
  if (cached) return cached;
  try {
    return await fetch(request);
  } catch (error) {
    // Offline on a path the build never made: the root page sends the learner on to Translate.
    const root = await shell.match(new URL("/", self.location.origin).href);
    if (root) return root;
    throw error;
  }
}

async function immutable(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) {
    const runtime = await caches.open(RUNTIME);
    await runtime.put(request, response.clone());
  }
  return response;
}

// Serves the saved copy at once and refreshes it behind the scenes (icons, manifest, fonts).
async function runtime(request, event) {
  const cache = await caches.open(RUNTIME);
  const cached = await cache.match(request);
  const fresh = fetch(request).then(async (response) => {
    // Opaque (status 0) is how a no-cors font stylesheet arrives; it is still the right bytes.
    if (response.ok || response.type === "opaque") await cache.put(request, response.clone());
    return response;
  });
  if (cached) {
    event.waitUntil(fresh.catch(() => undefined));
    return cached;
  }
  return fresh;
}

self.addEventListener("fetch", (event) => {
  const strategy = strategyFor(event.request);
  if (strategy === "page") event.respondWith(page(event.request));
  else if (strategy === "immutable") event.respondWith(immutable(event.request));
  else if (strategy === "runtime") event.respondWith(runtime(event.request, event));
});

self.addEventListener("push", (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch {
    message = { body: event.data ? event.data.text() : "" };
  }
  // Always show something: Safari revokes push permission from a worker that
  // receives a push without displaying a notification.
  event.waitUntil(
    self.registration.showNotification(message.title || "Polyglot Monster", {
      body: message.body || "",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: message.tag || "polyglot",
      data: { url: message.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const parsed = new URL(event.notification.data?.url || "/", self.location.origin);
  // Only our own pages: a notification must never open another site.
  const target = parsed.origin === self.location.origin ? parsed.href : self.location.origin + "/";
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows.find((client) => client.url.startsWith(self.location.origin));
      if (open) {
        await open.focus();
        if (open.url === target) return;
        // navigate() rejects or answers null for a window this worker does not control (opened before it
        // installed, or a hard reload): the reminder then opens its page in a new window instead of doing nothing.
        const moved = "navigate" in open ? await open.navigate(target).catch(() => null) : null;
        if (moved) return;
      }
      await self.clients.openWindow(target);
    })(),
  );
});
