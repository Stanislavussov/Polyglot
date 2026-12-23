/** The toolbar window: a text field for phones and for pages no extension may enter. */
import { ask } from "./lib/messages.js";
import type { UnsavedWord } from "./lib/save-queue.js";
import viewCss from "./lib/view.css";
import { el, msg, settingsLink, showLookup } from "./lib/view.js";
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
    if (text) void showLookup(body, { text });
  });
  const disconnect = el("button", { type: "button", class: "quiet" }, msg("disconnect"));
  disconnect.addEventListener("click", () => void ask({ type: "disconnect" }).then(() => window.location.reload()));
  document.body.append(
    el(
      "main",
      { class: "panel" },
      ...(await unsavedNotice()),
      form,
      body,
      el("footer", {}, disconnect, settingsLink()),
    ),
  );

  const handedOver = new URLSearchParams(window.location.search).get("text");
  if (handedOver) {
    input.value = handedOver;
    void showLookup(body, { text: handedOver });
  }
  input.focus();
}

void start();
