/** The toolbar window: a text field for phones and for pages no extension may enter. */
import { type HistoryState, linkTo, type Visit } from "./lib/history.js";
import { ask, type Request, type Selected } from "./lib/messages.js";
import type { UnsavedWord } from "./lib/save-queue.js";
import viewCss from "./lib/view.css";
import { CROSS, el, icon, msg, settingsLink, showLookup } from "./lib/view.js";
import popupCss from "./popup.css";

/** Words the learner was told are saved and that could not be, with the reason. */
async function unsavedNotice(): Promise<HTMLElement[]> {
  const answer = await ask<UnsavedWord[]>({ type: "unsaved" });
  if (!answer.ok || answer.value.length === 0) return [];
  const close = el("button", { type: "button" }, msg("close"));
  const notice = el(
    "section",
    { class: "unsaved", role: "alert" },
    el("h2", {}, msg("notSaved")),
    el("ul", {}, ...answer.value.map(({ text, error }) => el("li", {}, el("strong", {}, text), ` — ${msg(error)}`))),
    close,
  );
  close.addEventListener("click", () => void ask({ type: "forget-unsaved" }).then(() => notice.remove()));
  return [notice];
}

/** Words looked up before, each with the page it was met on, and whether the account keeps them too. */
function historyView(again: (selected: Selected) => void) {
  const summary = el("summary", {}, msg("history"));
  const list = el("ul", {});
  const day = new Intl.DateTimeFormat(chrome.i18n.getUILanguage(), { day: "numeric", month: "short" });

  const row = (visit: Visit, index: number): HTMLElement => {
    const { text, translation, pageLang, context, title } = visit;
    const word = el("button", { type: "button", class: "again" }, el("strong", {}, text));
    if (translation) word.append(el("span", {}, translation));
    word.addEventListener("click", () => {
      node.open = false;
      again({ text, ...(pageLang ? { pageLang } : {}), ...(context ? { context } : {}) });
    });
    const url = linkTo(visit);
    const name = title || (visit.url ? new URL(visit.url).hostname : "");
    const place = el("p", { class: "place" }, day.format(visit.at));
    if (url) place.append(" · ", el("a", { href: url, target: "_blank", rel: "noopener", title: name }, name));
    const label = chrome.i18n.getMessage("historyRemove", text);
    const remove = el("button", { type: "button", class: "close", title: label, "aria-label": label }, icon(CROSS));
    remove.addEventListener("click", async () => {
      await refresh({ type: "forget-history", at: visit.at });
      const left = list.querySelectorAll<HTMLElement>(".close");
      // The pressed button is gone: focus stays in the list instead of falling to the top of the window.
      (left[Math.min(index, left.length - 1)] ?? document.querySelector<HTMLElement>("#word"))?.focus();
    });
    return el("li", {}, el("div", {}, word, place), remove);
  };

  const clear = el("button", { type: "button", class: "quiet" }, msg("historyClear"));
  clear.addEventListener("click", async () => {
    await refresh({ type: "forget-history" });
    document.querySelector<HTMLElement>("#word")?.focus();
  });
  const keep = el("input", { type: "checkbox", id: "keep", "aria-describedby": "keep-hint" });
  keep.addEventListener("change", () => void refresh({ type: "keep-in-account", on: keep.checked }));
  const inAccount = el(
    "a",
    { href: `${__SITE__}/extension/#history`, target: "_blank", rel: "noopener" },
    msg("historyOpen"),
  );
  const account = el(
    "div",
    { class: "account" },
    el("label", { for: "keep" }, keep, msg("historyKeep")),
    el("p", { id: "keep-hint" }, msg("historyKeepHint")),
    inAccount,
  );
  const problem = el("p", { class: "problem", role: "alert" });
  const node = el("details", { class: "history" }, summary, problem, clear, list, account);

  async function refresh(
    request: Extract<Request, { type: "history" | "forget-history" | "keep-in-account" }> = { type: "history" },
  ) {
    const answer = await ask<HistoryState>(request);
    problem.textContent = answer.ok ? "" : msg(answer.error);
    if (!answer.ok) return;
    list.replaceChildren(...answer.value.visits.map(row));
    clear.hidden = answer.value.visits.length === 0;
    keep.checked = answer.value.inAccount;
    inAccount.hidden = !keep.checked;
  }
  return { node, refresh };
}

async function start(): Promise<void> {
  document.documentElement.lang = chrome.i18n.getUILanguage();
  document.head.append(el("style", {}, viewCss + popupCss));
  const status = await ask<boolean>({ type: "status" });
  const connected = status.ok && status.value;

  const body = el("div", { class: "body", "aria-live": "polite" });
  if (!connected) {
    const connect = el("button", { type: "button", class: "primary" }, msg("connect"));
    connect.addEventListener("click", () => void ask({ type: "connect" }).then(() => window.close()));
    body.append(
      el("img", { src: "monster.svg", alt: "", width: "200", height: "96" }),
      el("h1", {}, "Polyglot Monster"),
      el("p", { class: "note" }, msg("connectHint")),
      connect,
    );
    document.body.append(el("main", { class: "panel" }, body));
    return;
  }

  const input = el("input", { type: "text", id: "word", maxlength: "200", autocomplete: "off", spellcheck: "false" });
  const form = el(
    "form",
    {},
    el("label", { for: "word" }, msg("inputLabel")),
    input,
    el("button", { type: "submit", class: "primary" }, msg("translate")),
  );
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (text) look({ text });
  });
  const query = new URLSearchParams(window.location.search);
  const secret =
    query.has("private") || (await chrome.windows?.getCurrent().catch(() => undefined))?.incognito === true;
  const look = (selected: Selected) => {
    input.value = selected.text;
    void showLookup(body, { ...selected, ...(secret ? { unrecorded: true } : {}) }).then(() => history.refresh());
  };
  const history = historyView((selected) => {
    look(selected);
    input.focus();
  });
  await history.refresh();
  const disconnect = el("button", { type: "button", class: "quiet" }, msg("disconnect"));
  disconnect.addEventListener("click", () => void ask({ type: "disconnect" }).then(() => window.location.reload()));
  document.body.append(
    el(
      "main",
      { class: "panel" },
      ...(await unsavedNotice()),
      form,
      body,
      history.node,
      el("footer", {}, disconnect, settingsLink()),
    ),
  );

  const handedOver = query.get("text");
  if (handedOver) look({ text: handedOver });
  input.focus();
}

void start();
