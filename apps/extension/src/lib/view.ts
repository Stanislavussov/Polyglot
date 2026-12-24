/** The word and what can be done with it: one look for the card on a page and the toolbar window. */
import { FEATURE_GATES, type FeatureGate, type PaidFeatureId } from "@polyglot/core/paid-features";
import { ask, type CardSection, type Detail, type Failure, type Lookup, type Selected } from "./messages.js";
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

const SVG = "http://www.w3.org/2000/svg";
const GEAR =
  "M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z";

// Three dots drawn as round line ends of zero length.
const DOTS = "M5 12h.01M12 12h.01M19 12h.01";

export const CROSS = "M6 6l12 12M18 6L6 18";

export function icon(d: string): SVGSVGElement {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(SVG, "path");
  path.setAttribute("d", d);
  svg.append(path);
  return svg;
}

// The website's gem: one sign for "paid" everywhere.
const GEM = "M6 3h12l4 6-10 13L2 9ZM11 3 8 9l4 13 4-13-3-6M2 9h20";

/** A paid button says so quietly: an icon alone only turns grey, a word gets a thin gem after it. */
function markPaid(node: HTMLElement, name: string, gate: FeatureGate): void {
  if (gate.gem) {
    node.classList.add("paid");
    node.title = msg("paidPlan");
    if (node.textContent) node.append(el("span", { class: "gem" }, icon(GEM)));
  }
  node.setAttribute("aria-label", gate.gem ? `${name}. ${msg("paidPlan")}` : name);
}

/** What the card shows is set on the website, for every browser at once. */
export function settingsLink(place = ""): HTMLAnchorElement {
  const label = msg("cardSettings");
  const link = el("a", { class: `gear ${place}`.trim(), href: `${__SITE__}/extension/`, target: "_blank" }, icon(GEAR));
  link.rel = "noopener";
  link.title = label;
  link.setAttribute("aria-label", label);
  return link;
}

/** The sections this version can draw; one the server adds later is left out, not shown nameless. */
const SECTIONS: Record<string, { label: string } | undefined> = {
  translation: { label: "sectionTranslation" },
  meaning: { label: "sectionMeaning" },
  about: { label: "sectionAbout" },
  etymology: { label: "sectionEtymology" },
  synonyms: { label: "sectionSynonyms" },
  examples: { label: "sectionExamples" },
  usage: { label: "sectionUsage" },
};

const SITE_LINKS: Partial<Record<Failure, { label: string; path: string }>> = {
  errNoLanguages: { label: "openSettings", path: "/settings/" },
  errLimit: { label: "seePlans", path: "/plan/?feature=extension" },
  errSaveLimit: { label: "seePlans", path: "/plan/" },
  errLocked: { label: "seePlans", path: "/plan/" },
  errSentence: { label: "openSite", path: "/translate/" },
};

/** `feature`: what was pressed; the website then opens its plans at that line. */
function failureView(error: Failure, retry: () => void, feature?: string): Child[] {
  if (error === "disconnected") {
    return [
      el("p", { class: "note" }, msg("connectHint")),
      button(msg("connect"), "primary", () => void ask({ type: "connect" })),
    ];
  }
  const link = SITE_LINKS[error];
  if (error === "errLocked" && link) {
    // One line with a link in it, not a button: they came for a word, not for an offer.
    const href = `${__SITE__}${link.path}${feature ? `?feature=${encodeURIComponent(feature)}` : ""}`;
    const plans = el("a", { href, target: "_blank", rel: "noopener" }, msg(link.label));
    return [el("p", { class: "note", role: "alert" }, `${msg(error)} `, plans)];
  }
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

function detailText({ lang, lines, article }: Detail): Child[] {
  const nodes: Child[] = lines.map((line) => el("p", { lang }, line));
  if (article?.summary) nodes.push(el("p", { lang }, article.summary));
  if (article) {
    // The licence asks for the source, and the reader deserves to know which words are Wikipedia's.
    const source = { class: "source", href: article.url, target: "_blank", rel: "noopener" };
    nodes.push(el("a", source, `Wikipedia: ${article.title}`));
  }
  return nodes;
}

/** One section, asked for as soon as it is made. */
function detailView({ id: section, locked }: CardSection, lookup: Lookup, context: string | undefined): HTMLElement {
  const node = el("div", { class: "detail" });
  const load = async () => {
    node.replaceChildren(el("p", { class: "note" }, msg("sectionLoading")));
    const { text, sourceLang } = lookup;
    const result = await ask<Detail>({
      type: "detail",
      section,
      text,
      sourceLang,
      ...(context ? { context } : {}),
    });
    node.replaceChildren(
      ...(result.ok ? detailText(result.value) : failureView(result.error, () => void load(), section)),
    );
  };
  if (locked) node.replaceChildren(...failureView("errLocked", () => undefined, locked));
  else void load();
  return node;
}

/** Says "Saved" at once: the background script now owes the word to the dictionary, card or no card. */
function saveButton(lookup: Lookup, context: string | undefined, problems: HTMLElement): HTMLButtonElement {
  const show = (saved: boolean) => {
    save.textContent = msg(saved ? "saved" : "save");
    save.disabled = saved;
  };
  const save = button("", "primary", () => {
    show(true);
    problems.replaceChildren();
    const { text, sourceLang } = lookup;
    void ask({ type: "save", text, sourceLang, ...(context ? { context } : {}) }).then((result) => {
      // A lost connection is retried in the background; only a refusal takes the word back.
      if (result.ok || result.error === "errGeneral") return;
      show(false);
      problems.replaceChildren(...failureView(result.error, () => undefined));
    });
  });
  show(lookup.saved);
  return save;
}

/** The id the website knows hearing a word by. */
const SPEECH: PaidFeatureId = "pronunciation";

function speaker(lookup: Lookup, lang: string, text: string, problems: HTMLElement): Child[] {
  const token = lookup.audio.tokens[lang];
  const gate = FEATURE_GATES[lookup.audio.access];
  if (!gate.shown || !token) return [];
  const play = createPlayer(token);
  const say = (error: Failure) => problems.replaceChildren(...failureView(error, () => undefined, SPEECH));
  const node = button("", "speaker", () => {
    if (gate.opensPlans) return say("errLocked");
    problems.replaceChildren();
    node.disabled = true;
    void play().then((error) => {
      node.disabled = false;
      if (error) say(error);
    });
  });
  node.append(speakerIcon());
  markPaid(node, chrome.i18n.getMessage("listen", text), gate);
  return [node];
}

function translationView(lookup: Lookup, problems: HTMLElement): HTMLElement {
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
  return el("ul", {}, ...lines);
}

interface MenuItem {
  label: string;
  gate: FeatureGate;
  draw: () => HTMLElement;
}

/** What the "⋯" menu holds: one section open at a time, so the card stays small, and each asked for once. */
function menuView(items: MenuItem[]): HTMLElement {
  const panel = el("div", { class: "open-panel" });
  const buttons = items.map(({ label, gate, draw }) => {
    let drawn: HTMLElement | undefined;
    const node = button(label, "chip", () => {
      const opening = node.getAttribute("aria-expanded") !== "true";
      for (const other of buttons) other.setAttribute("aria-expanded", "false");
      node.setAttribute("aria-expanded", String(opening));
      if (opening) drawn ??= draw();
      panel.replaceChildren(...(opening && drawn ? [drawn] : []));
    });
    markPaid(node, label, gate);
    node.setAttribute("aria-expanded", "false");
    return node;
  });
  return el("div", { class: "menu" }, el("div", { class: "chips" }, ...buttons), panel);
}

/** The "⋯" beside Save and the menu it opens. Closing hides the menu and keeps what was already read. */
function moreView(items: MenuItem[]): { toggle: Child[]; menu: Child[] } {
  if (items.length === 0) return { toggle: [], menu: [] };
  const menu = menuView(items);
  menu.hidden = true;
  const toggle = button("", "more", () => {
    menu.hidden = !menu.hidden;
    toggle.setAttribute("aria-expanded", String(!menu.hidden));
  });
  toggle.append(icon(DOTS));
  toggle.title = msg("more");
  toggle.setAttribute("aria-label", msg("more"));
  toggle.setAttribute("aria-expanded", "false");
  return { toggle: [toggle], menu: [menu] };
}

function lookupView(lookup: Lookup, context: string | undefined, problems: HTMLElement): Child[] {
  const known = lookup.sections.flatMap((section) => {
    const { id, locked } = section;
    const label = SECTIONS[id]?.label;
    if (!label) return [];
    const draw = () =>
      id === "translation" ? translationView(lookup, problems) : detailView(section, lookup, context);
    // A paid part never opens by itself: a refusal under every word would be an advertisement.
    const mode = locked ? "tap" : section.mode;
    return [{ id, mode, label: msg(label), gate: FEATURE_GATES[locked ? "locked" : "ok"], draw }];
  });
  const open = known
    .filter(({ mode }) => mode === "auto")
    .map(({ id, label, draw }) =>
      id === "translation" ? draw() : el("section", {}, el("h2", { class: "lang" }, label), draw()),
    );
  const { toggle, menu } = moreView(known.filter(({ mode }) => mode === "tap"));
  const save = lookup.canSave
    ? saveButton(lookup, context, problems)
    : el("p", { class: "note" }, msg("errCannotSave"));
  // The menu opens under Save: it must not push the button away from the learner's finger.
  return [...open, el("div", { class: "actions" }, save, ...toggle), problems, ...menu];
}

/** Looks the word up and draws the outcome into `body`; a newer request on the same body wins. */
export async function showLookup(body: HTMLElement, selected: Selected & { unrecorded?: true }): Promise<void> {
  const turn = String(Number(body.dataset.turn ?? "0") + 1);
  body.dataset.turn = turn;
  const word = el("span", { class: "word" }, selected.text);
  const line = el("p", { class: "line headword" }, word);
  // Holds its line from the first frame, so the language's arrival moves nothing.
  const language = el("p", { class: "lang" }, "\u00a0");
  body.replaceChildren(language, line, el("p", { class: "note loading" }, msg("loading")));
  const result = await ask<Lookup>({ type: "lookup", ...selected });
  if (body.dataset.turn !== turn) return;
  body.lastElementChild?.remove();
  if (!result.ok) {
    body.append(...failureView(result.error, () => void showLookup(body, selected)));
    return;
  }
  const lookup = result.value;
  const problems = el("div", { role: "status", class: "problems" });
  word.textContent = lookup.text;
  word.lang = lookup.sourceLang;
  line.append(...speaker(lookup, lookup.sourceLang, lookup.text, problems));
  language.textContent = languageName(lookup.sourceLang);
  body.append(...lookupView(lookup, selected.context, problems));
}
