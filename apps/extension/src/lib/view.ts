/** The word and what can be done with it: one look for the card on a page and the toolbar window. */
import { ask, type Failure, type Lookup } from "./messages.js";
import { createPlayer, speakerIcon } from "./speaker.js";

export const msg = (key: string): string => chrome.i18n.getMessage(key) || key;

type Child = Node | string;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attributes: Record<string, string> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  // Text nodes only: a translation is never read as HTML.
  node.append(...children);
  return node;
}

/** `isTrusted`: the page being read can make up clicks, and must not be able to press our buttons. */
function button(label: string, className: string, onClick: () => void): HTMLButtonElement {
  const node = el("button", { type: "button", class: className }, label);
  node.addEventListener("click", (event) => {
    if (event.isTrusted) onClick();
  });
  return node;
}

export function languageName(code: string): string {
  try {
    const name = new Intl.DisplayNames([chrome.i18n.getUILanguage()], { type: "language" }).of(code) ?? code;
    return name.charAt(0).toLocaleUpperCase() + name.slice(1);
  } catch {
    return code;
  }
}

const SITE_LINKS: Partial<Record<Failure, { label: string; path: string }>> = {
  errNoLanguages: { label: "openSettings", path: "/settings/" },
  errLimit: { label: "seePlans", path: "/plan/" },
  errSaveLimit: { label: "seePlans", path: "/plan/" },
  errSpeechLocked: { label: "seePlans", path: "/plan/" },
  errSentence: { label: "openSite", path: "/translate/" },
};

function failureView(error: Failure, retry: () => void): Child[] {
  if (error === "disconnected") {
    return [
      el("p", { class: "note" }, msg("connectHint")),
      button(msg("connect"), "primary", () => void ask({ type: "connect" })),
    ];
  }
  const link = SITE_LINKS[error];
  const nodes: Child[] = [el("p", { class: "note", role: "alert" }, msg(error))];
  if (link) {
    nodes.push(
      el(
        "a",
        { class: "secondary", href: `${__SITE__}${link.path}`, target: "_blank", rel: "noopener" },
        msg(link.label),
      ),
    );
  }
  if (error === "errGeneral") nodes.push(button(msg("retry"), "secondary", retry));
  return nodes;
}

/** Says "Saved" at once: the background script now owes the word to the dictionary, card or no card. */
function saveButton(lookup: Lookup, problems: HTMLElement): HTMLButtonElement {
  const show = (saved: boolean) => {
    save.textContent = msg(saved ? "saved" : "save");
    save.disabled = saved;
  };
  const save = button("", "primary", () => {
    show(true);
    problems.replaceChildren();
    void ask({ type: "save", text: lookup.text, sourceLang: lookup.sourceLang }).then((result) => {
      // A lost connection is retried in the background; only a refusal takes the word back.
      if (result.ok || result.error === "errGeneral") return;
      show(false);
      problems.replaceChildren(...failureView(result.error, () => undefined));
    });
  });
  show(lookup.saved);
  return save;
}

function speaker(lookup: Lookup, lang: string, text: string, problems: HTMLElement): Child[] {
  const token = lookup.audio.tokens[lang];
  if (lookup.audio.access === "off" || !token) return [];
  const play = createPlayer(token);
  const node = button("", "speaker", () => {
    problems.replaceChildren();
    node.disabled = true;
    void play().then((error) => {
      node.disabled = false;
      if (error) problems.replaceChildren(...failureView(error, () => undefined));
    });
  });
  node.append(speakerIcon());
  node.setAttribute("aria-label", chrome.i18n.getMessage("listen", text));
  return [node];
}

function lookupView(lookup: Lookup, problems: HTMLElement): Child[] {
  const lines = lookup.translations.map(({ lang, text, synonyms }) =>
    el(
      "li",
      {},
      ...(lookup.translations.length > 1 ? [el("span", { class: "lang" }, languageName(lang))] : []),
      el(
        "span",
        { class: "line" },
        el(
          "span",
          { lang },
          el("span", { class: "translation" }, text),
          ...(synonyms.length > 0 ? [el("span", { class: "synonyms" }, ` (${synonyms.join(", ")})`)] : []),
        ),
        ...speaker(lookup, lang, text, problems),
      ),
    ),
  );
  return [
    el("ul", {}, ...lines),
    ...(lookup.canSave ? [saveButton(lookup, problems)] : [el("p", { class: "note" }, msg("errCannotSave"))]),
    problems,
  ];
}

/** Looks `text` up and draws the outcome into `body`; a newer request on the same body wins. */
export async function showLookup(body: HTMLElement, text: string, pageLang?: string): Promise<void> {
  const turn = String(Number(body.dataset.turn ?? "0") + 1);
  body.dataset.turn = turn;
  const word = el("span", { class: "word" }, text);
  const line = el("p", { class: "line headword" }, word);
  // Holds its line from the first frame, so the language's arrival moves nothing.
  const language = el("p", { class: "lang" }, "\u00a0");
  body.replaceChildren(language, line, el("p", { class: "note loading" }, msg("loading")));
  const result = await ask<Lookup>({ type: "lookup", text, ...(pageLang ? { pageLang } : {}) });
  if (body.dataset.turn !== turn) return;
  body.lastElementChild?.remove();
  if (!result.ok) {
    body.append(...failureView(result.error, () => void showLookup(body, text, pageLang)));
    return;
  }
  const lookup = result.value;
  const problems = el("div", { role: "status", class: "problems" });
  word.textContent = lookup.text;
  word.lang = lookup.sourceLang;
  line.append(...speaker(lookup, lookup.sourceLang, lookup.text, problems));
  language.textContent = languageName(lookup.sourceLang);
  body.append(...lookupView(lookup, problems));
}
