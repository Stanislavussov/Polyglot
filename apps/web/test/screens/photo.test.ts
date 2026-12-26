/**
 * Spec — a photo in the translator: it is translated in the language found or named; its words are listed, taken from the
 * list or from the photo itself, joined into phrases, and saved at once.
 */
import { expect, it, vi } from "vitest";
import { type Answers, expectStory, Late, OFFLINE, openScreen, Refusal, type Screen } from "./screen";

const PRINTED = ["Der", "Schweinebraten", "ist", "fertig", "42"];
/** Side by side in one line, each as wide as a fifth of the photo. */
const line = () => ({
  words: PRINTED.map((text, i) => ({
    text,
    confidence: 95,
    bbox: { x0: i * 200 + 10, y0: 400, x1: i * 200 + 190, y1: 460 },
  })),
});
vi.mock("tesseract.js", () => ({
  createWorker: async () => ({
    recognize: async () => ({ data: { blocks: [{ paragraphs: [{ lines: [line()] }] }] } }),
    terminate: async () => undefined,
  }),
}));

function camera(): void {
  vi.stubGlobal("createImageBitmap", async (file: Blob) => {
    if (file.type !== "image/png") throw new Error("not a photo");
    return { width: 1000, height: 1000, close: () => undefined };
  });
  const pen = {
    fillRect: () => undefined,
    drawImage: () => undefined,
    measureText: (text: string) => ({ width: text.length * 60 }),
    getImageData: (_x: number, _y: number, width: number, height: number) => ({
      width,
      height,
      data: new Uint8ClampedArray(width * height * 4).fill(255),
    }),
  };
  const canvas = HTMLCanvasElement.prototype;
  vi.spyOn(canvas, "getContext").mockImplementation((() => pen) as never);
  vi.spyOn(canvas, "toBlob").mockImplementation((done) => done(new Blob(["x"], { type: "image/jpeg" })));
  vi.spyOn(canvas, "toDataURL").mockImplementation(() => "data:photo");
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(() => new DOMRect(0, 0, 1000, 1000));
}

const dictionaries = { items: [{ id: 1, name: "Main", icon: null, isDefault: true, count: 5 }] };
const open = (answers: Answers = {}, kept = {}) =>
  openScreen("translate", "/", { answers: { "GET /dictionaries": dictionaries, ...answers }, before: camera, kept });

const choose = (screen: Screen, type = "image/png") =>
  screen.act("choose a photo", () => {
    const input = document.querySelector("input[type=file][accept='image/*']") as HTMLInputElement;
    Object.defineProperty(input, "files", { configurable: true, value: [new File(["x"], "photo", { type })] });
    Object.defineProperty(input, "value", { configurable: true, writable: true, value: "" });
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });

const stage = () => {
  const photos = [...document.querySelectorAll("img[src='data:photo']")];
  return photos.at(-1)?.parentElement as HTMLElement;
};
const pointer = (type: string, x: number, y: number, more = {}) =>
  new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, pointerId: 1, ...more });
const tap = (screen: Screen, x: number, y = 430) =>
  screen.act(`tap the photo at ${x}, ${y}`, async () => {
    stage().dispatchEvent(pointer("pointerdown", x, y, { pointerType: "touch" }));
    stage().dispatchEvent(pointer("pointerup", x, y, { pointerType: "touch" }));
    stage().dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: x, clientY: y }));
  });
const sweep = (screen: Screen, from: number, to: number) =>
  screen.act(`sweep the photo from ${from} to ${to}`, () => {
    for (const [type, x] of [
      ["pointerdown", from],
      ["pointermove", (from + to) / 2],
      ["pointermove", to],
      ["pointerup", to],
    ] as const)
      stage().dispatchEvent(pointer(type, x, 430, { pointerType: "mouse" }));
    stage().dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: to, clientY: 430 }));
  });

it("translates a photo and settles its language", async () => {
  const found = {
    sourceLang: "tr",
    otherLangs: ["az"],
    blocks: [{ text: "Çıkış", translation: "Exit", box: { x: 0.3, y: 0.5, width: 0.3, height: 0.1 } }],
  };
  const screen = await open({ "POST /photo/translate": found });
  await choose(screen);
  await screen.press("web.photo.yes");
  await screen.press("web.photo.language");
  await screen.press("web.photo.language");
  await screen.press("web.photo.another");
  await choose(screen);
  await screen.press("Azerbaijani");
  screen.answer({ "POST /photo/translate": { ...found, otherLangs: [] } });
  await choose(screen);
  expectStory(screen);
});

it("says why a photo could not be translated", async () => {
  const screen = await open();
  await choose(screen, "text/plain");
  for (const answer of [
    new Refusal(422, { code: "no_text" }),
    new Refusal(422, { code: "own_language" }),
    new Refusal(500),
    new Refusal(429, { code: "limit", resetAt: "2026-12-06T00:00:00Z" }),
    OFFLINE,
  ]) {
    screen.answer({ "POST /photo/translate": answer });
    await choose(screen);
  }
  await screen.press("web.photo.otherLanguage");
  screen.answer({ "POST /photo/translate": new Refusal(403, { code: "feature_locked", feature: "photoTranslate" }) });
  await choose(screen);
  expectStory(screen);
});

it("drops the answer about the photo before", async () => {
  const late = new Late();
  const screen = await open({ "POST /photo/translate": late });
  await choose(screen);
  screen.answer({ "POST /photo/translate": new Refusal(422, { code: "no_text" }) });
  await choose(screen);
  await screen.act("the first answer", () => late.give({ sourceLang: "tr", otherLangs: [], blocks: [] }));
  expectStory(screen);
});

it("takes words from the list and from the photo, and saves them", async () => {
  const screen = await open({
    "POST /photo/lookup": ({ text }: { text: string }) => ({ text, sourceLang: "de", translation: `<${text}>` }),
  });
  await choose(screen);
  await screen.press("web.photo.modeWords");
  await screen.press("Forelle");
  await screen.press("Blattsalat");
  await screen.press("Blattsalat");
  await tap(screen, 300);
  await screen.wait(1000);
  await screen.press("web.photo.addWord(word=ist)");
  await screen.wait(1000);
  await sweep(screen, 100, 700);
  await screen.wait(1000);
  await tap(screen, 100);
  await screen.wait(1000);
  await tap(screen, 900);
  await screen.wait(1000);
  await tap(screen, 500, 900);
  await screen.press("web.photo.save");
  await screen.wait(3000);
  expectStory(screen);
});

it("gives back what could not be saved, and what is no word", async () => {
  const screen = await open({
    "POST /photo/lookup": new Refusal(422, { code: "unknown_word" }),
    "POST /photo/save": new Refusal(422, { code: "cannot_save" }),
  });
  await choose(screen);
  await screen.press("web.photo.modeWords");
  await tap(screen, 100);
  await screen.wait(1000);
  await screen.press("Forelle");
  await screen.press("web.photo.save");
  await screen.wait(8000);
  screen.answer({ "POST /photo/save": new Refusal(429, { code: "limit", resetAt: "2026-12-06T00:00:00Z" }) });
  await screen.press("Blattsalat");
  await screen.press("web.photo.save");
  await screen.wait(8000);
  screen.answer({ "POST /photo/save": OFFLINE });
  await screen.press("web.photo.save");
  screen.answer({ "POST /photo/save": { entryId: 1 } });
  await screen.wait(8000);
  expectStory(screen);
});

it("says why there are no words, and takes up saves the last page did not hear of", async () => {
  const screen = await open({ "POST /photo/words": new Refusal(422, { code: "no_text" }) });
  await choose(screen);
  await screen.press("web.photo.modeWords");
  expectStory(screen);
  const cannot = await open({
    "POST /photo/words": { sourceLang: "de", canSave: false, words: [{ text: "Forelle", translation: "trout" }] },
  });
  await choose(cannot);
  await cannot.press("web.photo.modeWords");
  expectStory(cannot);
  const locked = await open({ "POST /photo/words": new Refusal(403, { code: "feature_locked", feature: "photo" }) });
  await choose(locked);
  await locked.press("web.photo.modeWords");
  expectStory(locked);
  const waiting = await openScreen("translate", "/", {
    before: () => {
      camera();
      const words = [{ text: "Forelle", sourceLang: "de", translation: "trout" }];
      sessionStorage.setItem("polyglot.unsettled-saves.1", JSON.stringify(words));
    },
  });
  await waiting.act("nothing is left waiting", () => expect(sessionStorage.length).toBe(0));
  expectStory(waiting);
});

it("opens the next photo on the tab the last one was left on", async () => {
  const screen = await open();
  await choose(screen);
  await screen.press("web.photo.modeWords");
  await choose(screen);
  expectStory(screen);
});
