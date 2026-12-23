/**
 * The small card beside the selected word. Injected only when the learner asks for a word, once per
 * frame. It lives in a closed shadow root, so the page can neither restyle it nor read it.
 */
import cardCss from "./card.css";
import { contextOf } from "./lib/context.js";
import type { OpenCard } from "./lib/messages.js";
import { type Box, placeCard, type Side, sideFor } from "./lib/place.js";
import viewCss from "./lib/view.css";
import { el, msg, settingsLink, showLookup } from "./lib/view.js";

interface Selected {
  text: string;
  box: Box | null;
  lang: string | undefined;
  /** The sentence around it; not taken from a text field: that is the reader's own writing. */
  context?: string | undefined;
  secret?: true;
}

/** The nearest `lang`: a page may quote another language, and says so on the quote. */
function langAround(node: Node | null): string | undefined {
  const element = node instanceof Element ? node : node?.parentElement;
  return element?.closest("[lang]")?.getAttribute("lang") || undefined;
}

function selected(): Selected {
  const active = document.activeElement;
  // Chrome gives a selected password as dots: not the secret, but still its length.
  if (active instanceof HTMLInputElement && active.type === "password") {
    return { text: "", box: active.getBoundingClientRect(), lang: undefined, secret: true };
  }
  // A text field keeps its selection to itself.
  if (active instanceof HTMLTextAreaElement || active instanceof HTMLInputElement) {
    const text = active.value.slice(active.selectionStart ?? 0, active.selectionEnd ?? 0);
    if (text.trim()) return { text, box: active.getBoundingClientRect(), lang: langAround(active) };
  }
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return { text: "", box: null, lang: langAround(document.body) };
  const box = selection.getRangeAt(0).getBoundingClientRect();
  return {
    text: selection.toString(),
    box: box.width + box.height > 0 ? box : null,
    lang: langAround(selection.anchorNode),
    context: contextOf(selection),
  };
}

/** A page's CSP can forbid <style> elements, not adopted sheets; Firefox refuses to adopt from an extension. */
function style(root: ShadowRoot, css: string): void {
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    root.adoptedStyleSheets = [sheet];
  } catch {
    root.append(el("style", {}, css));
  }
}

let close: ((giveFocusBack?: boolean) => void) | undefined;

function closeIcon(): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M6 6l12 12M18 6L6 18");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "2");
  path.setAttribute("stroke-linecap", "round");
  svg.append(path);
  return svg;
}

function open(textFromMenu: string | undefined): void {
  close?.();
  const { text, box, lang, context, secret } = selected();
  const word = secret ? "" : (textFromMenu ?? text).trim();

  const host = document.createElement("polyglot-card");
  // Whatever the page says about unknown elements stops here.
  host.style.cssText = "all: initial !important;";
  const root = host.attachShadow({ mode: "closed" });
  const closeButton = el("button", { type: "button", class: "close", "aria-label": msg("close") }, closeIcon());
  const body = el("div", { class: "body", "aria-live": "polite" });
  const panel = el(
    "div",
    { class: "panel", role: "dialog", "aria-label": "Polyglot", tabindex: "-1" },
    settingsLink("corner"),
    closeButton,
    body,
  );
  style(root, viewCss + cardCss);
  root.append(panel);
  document.documentElement.append(host);

  // Once the learner presses something in the card, it grows where it stands instead of jumping over the word.
  let side: Side | undefined;
  const place = () => {
    const { card, view } = sizes();
    const { left, top } = placeCard(box, card, view, side);
    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;
  };
  const sizes = () => ({
    card: { width: panel.offsetWidth, height: panel.offsetHeight },
    view: { width: window.innerWidth, height: window.innerHeight },
  });
  body.addEventListener(
    "click",
    () => {
      const { card, view } = sizes();
      side ??= sideFor(box, card, view);
    },
    true,
  );
  // The answer changes the height, which matters only for a card standing above its word.
  const resized = new ResizeObserver(place);
  resized.observe(panel);

  const before = document.activeElement;
  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Escape") close?.(true);
  };
  const onPointer = (event: PointerEvent) => {
    if (!event.composedPath().includes(host)) close?.();
  };
  close = (giveFocusBack = false) => {
    close = undefined;
    resized.disconnect();
    document.removeEventListener("keydown", onKey, true);
    document.removeEventListener("pointerdown", onPointer, true);
    host.remove();
    // Not after a click elsewhere or a new word: the learner has already moved on.
    if (giveFocusBack && before instanceof HTMLElement) before.focus({ preventScroll: true });
  };
  closeButton.addEventListener("click", () => close?.(true));
  document.addEventListener("keydown", onKey, true);
  document.addEventListener("pointerdown", onPointer, true);

  place();
  panel.focus({ preventScroll: true });
  if (word) void showLookup(body, { text: word, ...(lang ? { pageLang: lang } : {}), ...(context ? { context } : {}) });
  else body.append(el("p", { class: "note", role: "alert" }, msg("errEmpty")));
}

// Injected again on every request: the listener of the first time still stands.
const page = window as Window & { polyglotCard?: true };
if (!page.polyglotCard) {
  page.polyglotCard = true;
  chrome.runtime.onMessage.addListener((message: OpenCard) => {
    if (message.type === "open-card") open(message.text);
  });
}
