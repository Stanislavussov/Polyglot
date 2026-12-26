/**
 * Spec — the sound of the word games in a browser:
 *
 * 1. Everything sounds from one element, which a silent sound inside a tap has woken: a phone lets no other sound later.
 * 2. The end is told once it comes, a pause by a call or another player included, and at once for a sound already over.
 * 3. A sound the browser does not let play is refused, and its end is never told.
 */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { speakers } from "./speakers";

const heard: string[] = [];
let isBlocked = false;
let isShort = false;
let element: FakeAudio;
class FakeAudio {
  src = "";
  paused = true;
  onended = () => {};
  onpause = () => {};
  constructor() {
    element = this;
  }
  async play() {
    if (isBlocked) throw new DOMException("no tap", "NotAllowedError");
    heard.push(this.src);
    this.paused = isShort;
  }
  pause() {
    this.paused = true;
    this.onpause();
  }
}
const sound = (name: string) => ({ name }) as unknown as Blob;

beforeEach(() => {
  heard.length = 0;
  isBlocked = false;
  isShort = false;
  vi.stubGlobal("Audio", FakeAudio);
  vi.spyOn(URL, "createObjectURL").mockImplementation((made) => (made as unknown as { name: string }).name);
});
afterEach(() => vi.unstubAllGlobals());

it("wakes the element inside a tap and plays the words from the same one", async () => {
  const speaker = speakers.open();
  speaker.unlock();
  await speaker.play(sound("tree"), () => undefined);
  expect(heard).toEqual([expect.stringMatching(/^data:audio/), "tree"]);
});

it.each([
  ["it ends", () => element.onended()],
  ["it is paused", () => element.pause()],
])("tells that a sound is over when %s", async (_, end) => {
  const over = vi.fn();
  await speakers.open().play(sound("tree"), over);
  expect(over).not.toHaveBeenCalled();
  end();
  expect(over).toHaveBeenCalledTimes(1);
});

it("tells it at once for a sound that was over before it was listened to", async () => {
  isShort = true;
  const over = vi.fn();
  await speakers.open().play(sound("a"), over);
  expect(over).toHaveBeenCalledTimes(1);
});

it("refuses a sound the browser does not let play", async () => {
  isBlocked = true;
  const over = vi.fn();
  await expect(speakers.open().play(sound("tree"), over)).rejects.toThrow();
  expect(over).not.toHaveBeenCalled();
});
