import { isApiError } from "../lib/api-error";
import { pastedText } from "../lib/clipboard-paste";
import { lockedFeature } from "../lib/locked-feature";
import type { Api } from "./api";
import type { Microphone } from "./microphone";
import type { Offers } from "./offers";
import type { Clipboard, Recorder, Recording } from "./ports";
import { createStore, type Store } from "./store";

const VOICE_ERRORS: Record<string, string> = {
  voice_too_long: "web.voice.tooLong",
};

export function joinSpoken(typed: string, spoken: string, maxLength: number): string {
  const joined = typed === "" || /\s$/.test(typed) ? typed + spoken : `${typed} ${spoken}`;
  return joined.slice(0, maxLength);
}

export interface ComposerState {
  /** Null while the text is typed. */
  voice: "recording" | "reading" | null;
  error: { key: string; params: Record<string, string | number> } | null;
}

/** Voice and paste for every text box: translate, questions about a word, the mentor, the grammar check. */
export interface Composer extends Store<ComposerState> {
  record: () => Promise<void>;
  /** The words that were said, or null when they could not be read. */
  finish: () => Promise<string | null>;
  /** How loud it is now, 0 to 1. */
  level: () => number;
  /** What the clipboard holds; empty when the learner's device does not give it. */
  paste: (maxLength: number) => Promise<string>;
  canPaste: () => boolean;
  stop: () => void;
}

export function createComposer(ports: {
  api: Pick<Api, "transcribe">;
  clipboard: Clipboard;
  microphone: Pick<Microphone, "off">;
  offers: Pick<Offers, "show">;
  recorder: Recorder;
}): Composer {
  const { api, clipboard, microphone, offers, recorder } = ports;
  const { get, set, subscribe } = createStore<ComposerState>({ voice: null, error: null });
  let recording: Recording | null = null;
  let stopped = false;

  return {
    get,
    subscribe,
    level: () => recording?.level() ?? 0,
    async record() {
      set({ error: null });
      try {
        const started = await recorder.start();
        // The box was closed while the learner was asked for the microphone: it must not stay on.
        if (stopped) return started.cancel();
        recording = started;
        set({ voice: "recording" });
      } catch {
        set({ error: { key: "web.voice.denied", params: {} } });
      }
    },
    // Same path as the bot's voice message: the server reads the recording with the same model and gate.
    async finish() {
      if (!recording) return null;
      const said = recording;
      recording = null;
      set({ voice: "reading" });
      try {
        return (await api.transcribe(await said.stop())).text;
      } catch (error) {
        const { code = "", body } = isApiError(error) ? error : { body: {} };
        if (code === "voice_off") microphone.off();
        const locked = lockedFeature(error);
        if (locked) offers.show(locked);
        else set({ error: { key: VOICE_ERRORS[code] ?? "web.voice.failed", params: { max: body.max ?? 0 } } });
        return null;
      } finally {
        set({ voice: null });
      }
    },
    canPaste: () => clipboard.readable(),
    async paste(maxLength) {
      try {
        return pastedText(await clipboard.read(), maxLength);
      } catch {
        // Refused: the learner pastes by hand.
        return "";
      }
    },
    stop() {
      stopped = true;
      recording?.cancel();
      recording = null;
    },
  };
}
