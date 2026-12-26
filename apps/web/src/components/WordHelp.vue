<template>
  <!-- Help with a word anywhere on the site: selected, or tapped in a text one came to read. The browser extension does the
       same on other sites and hands its request over to this one here, so there are never two cards. -->
  <PopoverRoot :open="word !== null" @update:open="(open) => !open && close()">
    <PopoverPortal>
      <PopoverContent
        v-if="word"
        class="menu z-[60] w-max max-w-[min(20rem,calc(100vw-2rem))] px-4 py-3 outline-none"
        :aria-label="word.text"
        :reference="place"
        side="bottom"
        :side-offset="10"
        :collision-padding="16"
        data-word-card
        @open-auto-focus.prevent
        @close-auto-focus="giveFocusBack"
        @interact-outside="keepForNextWord"
      >
        <LimitNotice v-if="limit" :reset-at="limit.resetAt" />
        <ul v-else-if="found?.canSave" role="status">
          <SuggestedWord :word="found.text" :lang="found.sourceLang" :saved="saved" :saving="false" :failed="false" :limit="null" @save="save">{{ found.translation }}</SuggestedWord>
        </ul>
        <p v-else class="break-words text-base" role="status">
          <b :lang="word.lang">{{ word.text }}</b>
          <span class="ml-2 text-sm">{{ found ? found.translation : t(trouble ? TROUBLE[trouble] : "web.photo.translatingWord") }}</span>
        </p>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>

<script setup lang="ts">
import { sentenceAround } from "@polyglot/core/sentence-around";
import { PopoverContent, PopoverPortal, PopoverRoot } from "reka-ui";
import { onBeforeUnmount, onMounted, shallowRef } from "vue";
import { t, lang as uiLang } from "../lib/i18n";
import { me } from "../lib/me-store";
import { settings } from "../lib/settings-store";
import { useWordHelp } from "../lib/use-word-help";
import { isForeign, isShortEnough, type Span, wordAt, wordBeside } from "../lib/word-help";
import LimitNotice from "./LimitNotice.vue";
import SuggestedWord from "./SuggestedWord.vue";

const TROUBLE = { tooLong: "web.help.tooLong", unknown: "web.photo.unknownWord", failed: "web.common.error" } as const;
/** A selection grows by the finger or the mouse: it is read once it has stood still. Every reading may cost an answer of the AI. */
const STILL_MS = 450;
const BLOCKS = "p,li,td,th,dd,dt,h1,h2,h3,h4,h5,h6,blockquote,div,section,article";
/** What is sent by the extension when the learner calls it on our own site. */
const EXTENSION_ASKS = "polyglot-word-help";

const { ask, close, found, limit, save, saved, trouble, word } = useWordHelp();
const range = shallowRef<Range | null>(null);
const place = { getBoundingClientRect: () => range.value?.getBoundingClientRect() ?? new DOMRect() };

const elementOf = (node: Node): Element | null => (node instanceof Element ? node : node.parentElement);

function sentenceOf(picked: Range): string | undefined {
  const block = elementOf(picked.startContainer)?.closest(BLOCKS);
  if (!block) return undefined;
  const before = document.createRange();
  before.setStart(block, 0);
  before.setEnd(picked.startContainer, picked.startOffset);
  const start = before.toString().length;
  return sentenceAround(block.textContent ?? "", start, start + picked.toString().length) || undefined;
}

/** `called`: the learner asked for this very text, so its language is not weighed. */
function helpWithSelection(called = false): void {
  const selection = window.getSelection();
  if (!me.value || !selection || selection.isCollapsed || selection.rangeCount === 0) return;
  const picked = selection.getRangeAt(0);
  const element = elementOf(picked.commonAncestorContainer);
  const text = selection.toString().replace(/\s+/g, " ").trim();
  // A test of the level has no help; what one writes is one's own; and the card's own text needs none.
  if (!element || element.closest("input,textarea,[contenteditable=true],[data-no-word-help],[data-word-card]")) return;
  const marked = element.closest("[lang]:not(html)")?.getAttribute("lang") ?? null;
  if (!isShortEnough(text)) return;
  if (!called && !isForeign(text, marked, settings.value?.nativeLang ?? uiLang.value, uiLang.value)) return;
  const same = range.value && word.value && picked.compareBoundaryPoints(Range.START_TO_START, range.value) === 0 && word.value.text === text;
  if (same) return;
  range.value = picked.cloneRange();
  const context = sentenceOf(picked);
  void ask({ text, lang: marked ?? settings.value?.learningLangs[0] ?? "en", ...(context ? { context } : {}) });
}

let timer: ReturnType<typeof setTimeout> | undefined;
let pressed = false;
function soon(): void {
  clearTimeout(timer);
  if (!pressed) timer = setTimeout(() => helpWithSelection(), STILL_MS);
}
const onDown = (event: PointerEvent): void => {
  pressed = event.pointerType === "mouse";
};
const onUp = (): void => {
  if (pressed) {
    pressed = false;
    soon();
  }
};

const readable = (target: EventTarget | null): Element | null => (target instanceof Element ? target.closest("[data-word-help]") : null);

function select(node: Text, { start, end }: Span): void {
  window.getSelection()?.setBaseAndExtent(node, start, node, end);
}

function textUnder(x: number, y: number): { node: Text; offset: number } | null {
  // Safari before 18.4 and Chrome before 128 know only the second one.
  const at = document.caretPositionFromPoint?.(x, y);
  const old = at ? null : document.caretRangeFromPoint?.(x, y);
  const node = at?.offsetNode ?? old?.startContainer;
  return node instanceof Text ? { node, offset: at?.offset ?? old?.startOffset ?? 0 } : null;
}

function onClick(event: MouseEvent): void {
  const text = readable(event.target);
  if (!text || !window.getSelection()?.isCollapsed) return;
  const under = textUnder(event.clientX, event.clientY);
  const span = under && wordAt(under.node.data, under.offset, text.getAttribute("lang") ?? "en");
  if (!span) return close();
  select(under.node, span);
  helpWithSelection();
}

function onKey(event: KeyboardEvent): void {
  const text = event.target instanceof Element && event.target.matches("[data-word-help]") ? event.target : null;
  const node = text?.firstChild;
  if (!text || !(node instanceof Text) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.key === "Enter" && word.value) {
    event.preventDefault();
    document.querySelector<HTMLElement>("[data-word-card] button")?.focus();
    return;
  }
  const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : null;
  if (!step) return;
  event.preventDefault();
  const picked = window.getSelection();
  const from = picked && !picked.isCollapsed && picked.anchorNode === node ? { start: picked.anchorOffset, end: picked.focusOffset } : null;
  const next = wordBeside(node.data, text.getAttribute("lang") ?? "en", from, step);
  if (next) select(node, next);
}

/** Reka closes on a tap outside after the tap has already opened the next word. */
function keepForNextWord(event: Event): void {
  const { originalEvent } = (event as CustomEvent<{ originalEvent: Event }>).detail;
  if (readable(originalEvent.target)) event.preventDefault();
}

function giveFocusBack(event: Event): void {
  event.preventDefault();
  const from = range.value && elementOf(range.value.startContainer)?.closest<HTMLElement>("[data-word-help]");
  if (from && (document.activeElement === document.body || document.activeElement?.closest("[data-word-card]"))) from.focus({ preventScroll: true });
}

const onCalled = (): void => helpWithSelection(true);
onMounted(() => {
  document.addEventListener("selectionchange", soon);
  document.addEventListener("pointerdown", onDown, true);
  document.addEventListener("pointerup", onUp, true);
  document.addEventListener("pointercancel", onUp, true);
  document.addEventListener("click", onClick);
  document.addEventListener("keydown", onKey);
  window.addEventListener(EXTENSION_ASKS, onCalled);
});
onBeforeUnmount(() => {
  clearTimeout(timer);
  document.removeEventListener("selectionchange", soon);
  document.removeEventListener("pointerdown", onDown, true);
  document.removeEventListener("pointerup", onUp, true);
  document.removeEventListener("pointercancel", onUp, true);
  document.removeEventListener("click", onClick);
  document.removeEventListener("keydown", onKey);
  window.removeEventListener(EXTENSION_ASKS, onCalled);
});
</script>
