/**
 * The only part that holds the token and talks to the server. The page being read never sees
 * either: the card asks here by message and gets back words.
 */
import { failureOf } from "./lib/failure.js";
import { createHistory, forAccount, type HistoryState, type Page, type Visit, visitOf } from "./lib/history.js";
import type { Lookup, OpenCard, Request, Result, Selected } from "./lib/messages.js";
import { createSaveQueue, type PendingWord } from "./lib/save-queue.js";

const MENU_ID = "translate-selection";
const RETRY_ALARM = "send-saves";
const BROWSER_NAMES = { chrome: "Chrome", firefox: "Firefox", safari: "Safari" } as const;

// By default every injected script may read storage; the token is for this script alone.
// Firefox and Safari have no such switch for `local`, there the card simply never asks.
void chrome.storage.local.setAccessLevel?.({ accessLevel: "TRUSTED_CONTEXTS" })?.catch(() => undefined);

async function stored(key: "token" | "verifier"): Promise<string | undefined> {
  const value = (await chrome.storage.local.get(key))[key];
  return typeof value === "string" ? value : undefined;
}

async function call(path: string, body: object, token?: string): Promise<{ status: number; body: unknown }> {
  const response = await fetch(`${__SITE__}/api/ext/${path}`, {
    method: "POST",
    credentials: "omit",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: response.status === 204 ? null : await response.json().catch(() => ({})) };
}

/** The spoken word as base64: messages between scripts carry JSON, not bytes. */
async function speech(token: string): Promise<Result<string>> {
  const account = await stored("token");
  if (!account) return { ok: false, error: "disconnected" };
  const response = await fetch(`${__SITE__}/api/ext/speak`, {
    method: "POST",
    credentials: "omit",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${account}` },
    body: JSON.stringify({ token }),
  });
  if (response.status === 403) return { ok: false, error: "errLocked" };
  if (!response.ok) return { ok: false, error: response.status === 401 ? "disconnected" : "errSpeech" };
  const bytes = new Uint8Array(await response.arrayBuffer());
  return { ok: true, value: btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join("")) };
}

async function asLearner(
  action: "lookup" | "detail" | "save" | "remember" | "forget",
  body: object,
): Promise<Result<unknown>> {
  const token = await stored("token");
  if (!token) return { ok: false, error: "disconnected" };
  // Chrome stops an idle service worker after 30 s, and a full card can take that long.
  const keepAlive = setInterval(() => void chrome.runtime.getPlatformInfo(), 20_000);
  try {
    const answer = await call(action, body, token);
    if (answer.status === 200) return { ok: true, value: answer.body };
    // Whoever connects next decides anew whether their words go to the account.
    if (answer.status === 401) await chrome.storage.local.remove(["token", "inAccount"]);
    return { ok: false, error: failureOf(action, answer.status, (answer.body ?? {}) as { code?: string }) };
  } finally {
    clearInterval(keepAlive);
  }
}

const saves = createSaveQueue(
  {
    read: async () => {
      const { queue = [], unsaved = [] } = await chrome.storage.local.get(["queue", "unsaved"]);
      return { queue, unsaved } as Awaited<ReturnType<Parameters<typeof createSaveQueue>[0]["read"]>>;
    },
    write: (state) => chrome.storage.local.set(state),
  },
  // No connection at all throws; to the queue it is one more reason to try later.
  (word) => asLearner("save", word).catch(() => ({ ok: false, error: "errGeneral" })),
);

async function sendSaves(): Promise<void> {
  // Set before sending: if the browser stops this script midway, the alarm starts it again.
  if (!(await saves.isEmpty())) await chrome.alarms.create(RETRY_ALARM, { periodInMinutes: 1 });
  await saves.flush();
  if (await saves.isEmpty()) await chrome.alarms.clear(RETRY_ALARM);
  await showUnsavedBadge();
}

/** The card may be long gone: a word that could not be saved is announced on the toolbar icon. */
async function showUnsavedBadge(): Promise<void> {
  const count = (await saves.unsaved()).length;
  // Words wait, and no account to send them to: the toolbar window then offers to connect.
  const stuck = !(await saves.isEmpty()) && !(await stored("token"));
  await chrome.action.setBadgeBackgroundColor({ color: "#ba1a1a" });
  await chrome.action.setBadgeText({ text: count > 0 ? String(count) : stuck ? "!" : "" });
}

/** Answers with the word's fate, but the card does not wait for it. */
async function save(word: PendingWord): Promise<Result<unknown>> {
  await saves.add(word);
  await sendSaves();
  // The word stays in the queue and goes out once the account is connected again.
  if ((await saves.holds(word)) && !(await stored("token"))) return { ok: false, error: "disconnected" };
  const refused = (await saves.unsaved()).find(
    (item) => item.text === word.text && item.sourceLang === word.sourceLang,
  );
  return refused ? { ok: false, error: refused.error } : { ok: true, value: null };
}

const visits = createHistory({
  read: async () => ((await chrome.storage.local.get("visits")).visits ?? []) as Visit[],
  write: (list) => chrome.storage.local.set({ visits: list }),
});

const inAccount = async () => (await chrome.storage.local.get("inAccount")).inAccount === true;

/** This browser's list always; the account's too when the learner has switched that on. */
async function remember(visit: Omit<Visit, "at">): Promise<void> {
  const kept = await visits.add(visit);
  // The answer does not wait for this one; a word the account missed is still in this browser.
  if (await inAccount()) void asLearner("remember", forAccount(kept)).catch(() => undefined);
}

async function lookup(selected: Selected, page: Page | undefined, secret: boolean): Promise<Result<unknown>> {
  // No connection at all throws; the word still belongs in the history.
  const result = await asLearner("lookup", selected).catch(() => ({
    ok: false as const,
    error: "errGeneral" as const,
  }));
  const visit = secret ? null : visitOf(selected, result as Result<Lookup>, page);
  // A full or broken storage must not cost the learner their answer.
  if (visit) await remember(visit).catch(() => undefined);
  if (!result.ok) return result;
  const found = result.value as Lookup;
  const waiting = await saves.holds({ text: found.text, sourceLang: found.sourceLang });
  return { ok: true, value: { ...found, saved: found.savedEntryId !== null || waiting } };
}

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");

/** Opens our connect page with the hash of a secret only this browser knows. */
async function startConnecting(): Promise<Result<null>> {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  await chrome.storage.local.set({ verifier });
  await chrome.tabs.create({ url: `${__SITE__}/extension/?challenge=${base64url(new Uint8Array(digest))}` });
  return { ok: true, value: null };
}

async function redeem(code: string): Promise<Result<null>> {
  const verifier = await stored("verifier");
  if (!verifier) return { ok: false, error: "errGeneral" };
  const { status, body } = await call("token", { code, verifier, browser: BROWSER_NAMES[__BROWSER__] });
  const token = (body as { token?: unknown } | null)?.token;
  if (status !== 200 || typeof token !== "string") return { ok: false, error: "errGeneral" };
  await chrome.storage.local.set({ token });
  await chrome.storage.local.remove("verifier");
  void sendSaves();
  return { ok: true, value: null };
}

async function disconnect(): Promise<Result<null>> {
  const token = await stored("token");
  await chrome.storage.local.remove(["token", "inAccount"]);
  // The next account must not receive this one's words.
  await saves.clear();
  await visits.clear();
  await showUnsavedBadge();
  // Forgotten here either way; when the server is out of reach, the website's settings still list this browser.
  if (token) await call("disconnect", {}, token).catch(() => undefined);
  return { ok: true, value: null };
}

async function history(
  request: Extract<Request, { type: "history" | "forget-history" | "keep-in-account" }>,
): Promise<Result<HistoryState>> {
  if (request.type === "keep-in-account") await chrome.storage.local.set({ inAccount: request.on });
  if (request.type === "forget-history") {
    const { at } = request;
    const word = at === undefined ? undefined : (await visits.list()).find((visit) => visit.at === at);
    // The account first: a word must not look deleted here while it is still there.
    if (await inAccount()) {
      const { text, url } = word ? forAccount(word) : { text: "", url: null };
      const forgotten = await asLearner("forget", word ? { word: { text, url } } : {});
      if (!forgotten.ok) return forgotten;
    }
    await (at === undefined ? visits.clear() : visits.remove(at));
  }
  return { ok: true, value: { visits: await visits.list(), inAccount: await inAccount() } };
}

/** The message without its label: what is left goes to the server as it is. */
function withoutType<T extends Request>({ type: _type, ...rest }: T): Omit<T, "type"> {
  return rest;
}

function handle(request: Request, sender: chrome.runtime.MessageSender): Promise<Result<unknown>> {
  switch (request.type) {
    case "lookup": {
      const { unrecorded, ...selected } = withoutType(request);
      // Without its own permission a tab may hide its address; the sender always gives the one of its frame.
      const page = sender.tab && { title: sender.tab.title, url: sender.tab.url ?? sender.url };
      return lookup(selected, page, unrecorded === true || sender.tab?.incognito === true);
    }
    case "detail":
      return asLearner("detail", withoutType(request));
    case "save":
      return save(withoutType(request));
    case "speak":
      return speech(request.token).catch(() => ({ ok: false, error: "errSpeech" }));
    case "connect":
      return startConnecting();
    case "redeem":
      // Only our own connect page may hand over a code.
      return sender.url && new URL(sender.url).origin === __SITE__
        ? redeem(request.code)
        : Promise.resolve({ ok: false, error: "errGeneral" });
    case "status":
      return stored("token").then((token) => ({ ok: true, value: token !== undefined }));
    case "unsaved":
      return saves.unsaved().then((value) => ({ ok: true, value }));
    case "forget-unsaved":
      return saves
        .forgetUnsaved()
        .then(showUnsavedBadge)
        .then(() => ({ ok: true, value: null }));
    case "history":
    case "forget-history":
    case "keep-in-account":
      // Our own window only: a script living in a page has no business with the other pages.
      return sender.url?.startsWith(chrome.runtime.getURL(""))
        ? history(request)
        : Promise.resolve({ ok: false, error: "errGeneral" });
    case "disconnect":
      return disconnect();
  }
}

chrome.runtime.onMessage.addListener((request: Request, sender, respond) => {
  if (sender.id !== chrome.runtime.id) return;
  handle(request, sender).then(respond, () => respond({ ok: false, error: "errGeneral" }));
  // Keeps the channel open for the asynchronous answer.
  return true;
});

/** The frame whose text is selected, for the keyboard shortcut, which does not say. */
async function frameWithSelection(tabId: number): Promise<number> {
  const frames = await chrome.scripting
    .executeScript({ target: { tabId, allFrames: true }, func: () => window.getSelection()?.toString().trim() ?? "" })
    .catch(() => []);
  return frames.find((frame) => frame.result)?.frameId ?? 0;
}

async function openCardIn(tabId: number, frameId: number, message: OpenCard): Promise<void> {
  await chrome.scripting.executeScript({ target: { tabId, frameIds: [frameId] }, files: ["card.js"] });
  await chrome.tabs.sendMessage(tabId, message, { frameId });
}

/** Our own site helps with words by itself, in every browser and on every phone: one card, never two. */
async function askOurSite(tabId: number): Promise<void> {
  await chrome.scripting.executeScript({
    target: { tabId },
    func: () => window.dispatchEvent(new Event("polyglot-word-help")),
  });
}

async function translateIn(tab: chrome.tabs.Tab | undefined, selection?: { text?: string; frameId?: number }) {
  if (tab?.id !== undefined && tab.url && new URL(tab.url).origin === __SITE__) return askOurSite(tab.id);
  const message: OpenCard = { type: "open-card", ...(selection?.text ? { text: selection.text } : {}) };
  if (tab?.id !== undefined && tab.id >= 0) {
    const frameId = selection?.frameId ?? (await frameWithSelection(tab.id));
    try {
      return await openCardIn(tab.id, frameId, message);
    } catch {
      // A frame from another site is closed to us; the page around it may not be.
      if (frameId !== 0 && message.text) {
        try {
          return await openCardIn(tab.id, 0, message);
        } catch {
          // Falls through to a window of our own.
        }
      }
    }
  }
  // The browser's own pages, its store and its PDF viewer let no extension in.
  // Our page always opens in a normal window: it has to be told where the word came from.
  const query = message.text
    ? `?${new URLSearchParams({ text: message.text, ...(tab?.incognito ? { private: "1" } : {}) })}`
    : "";
  await chrome.tabs.create({ url: chrome.runtime.getURL(`popup.html${query}`) });
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === RETRY_ALARM) void sendSaves();
});
chrome.runtime.onStartup.addListener(() => void sendSaves());

// Firefox for Android has neither menus nor shortcuts: there the toolbar window does the work.
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus?.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ID,
      title: chrome.i18n.getMessage("menuTranslate"),
      contexts: ["selection"],
    });
  });
});

chrome.contextMenus?.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== MENU_ID) return;
  void translateIn(tab, { text: info.selectionText, frameId: info.frameId });
});

chrome.commands?.onCommand.addListener((command, tab) => {
  if (command !== MENU_ID) return;
  if (tab) void translateIn(tab);
  else void chrome.tabs.query({ active: true, currentWindow: true }).then(([active]) => translateIn(active));
});
