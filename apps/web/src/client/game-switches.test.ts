import { expect, it } from "vitest";
import { CLOSED, keptIn } from "../../test/client-of";
import { createGameSwitches } from "./game-switches";

it("has both on until the learner turns one off, and remembers that on this device", () => {
  const storage = keptIn(new Map());
  const switches = createGameSwitches({ storage });
  expect(switches.get()).toEqual({ translation: true, voice: true });
  switches.turn("voice", false);
  expect(createGameSwitches({ storage }).get()).toEqual({ translation: true, voice: false });
  switches.turn("voice", true);
  expect(createGameSwitches({ storage }).get().voice).toBe(true);
});

it("holds a choice for the visit where nothing can be kept", () => {
  const switches = createGameSwitches({ storage: CLOSED });
  switches.turn("translation", false);
  expect(switches.get().translation).toBe(false);
});
