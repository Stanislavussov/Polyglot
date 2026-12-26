import type { KidsMusic } from "../client/game-ports.ts";
import { KIDS_TUNE_SECONDS, type KidsTune, kidsSoundUrl } from "../lib/kids-sounds.ts";

/** Each file carries this much of its other end on both sides, so the loop never meets the silence MP3 adds. */
export const TUNE_MARGIN_SECONDS = 0.5;
const LOUD = 0.5;
const BEHIND_VOICE = 0.14;
const FADE_SECONDS = 0.25;

// Web Audio, not an <audio> element: an iPhone ignores an element's volume, and an element pauses at every loop.
export function createKidsMusic(): KidsMusic {
  let context: AudioContext | null = null;
  let volume: GainNode | null = null;
  let source: AudioBufferSourceNode | null = null;
  let wanted: KidsTune | null = null;
  let quiet = false;
  const tunes = new Map<KidsTune, Promise<AudioBuffer>>();

  const slide = (to: number): void => {
    if (context && volume) volume.gain.setTargetAtTime(to, context.currentTime, FADE_SECONDS / 3);
  };
  const level = (): number => (quiet ? BEHIND_VOICE : LOUD);
  const fetchTune = async (audio: AudioContext, tune: KidsTune): Promise<AudioBuffer> => {
    const response = await fetch(kidsSoundUrl(`music/${tune}`));
    if (!response.ok) throw new Error(`No kids tune: ${tune}`);
    return audio.decodeAudioData(await response.arrayBuffer());
  };

  const silence = (): void => {
    const old = source;
    source = null;
    wanted = null;
    if (!old || !context) return;
    slide(0);
    old.stop(context.currentTime + FADE_SECONDS);
  };

  async function begin(tune: KidsTune): Promise<void> {
    if (!context || !volume) return;
    const audio = context;
    const file = tunes.get(tune) ?? fetchTune(audio, tune);
    tunes.set(tune, file);
    try {
      const buffer = await file;
      if (wanted !== tune || source || !volume) return;
      source = audio.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = TUNE_MARGIN_SECONDS / 2;
      source.loopEnd = source.loopStart + KIDS_TUNE_SECONDS[tune];
      // A volume of its own, so a tune still fading out does not come back with the new one.
      volume = audio.createGain();
      volume.gain.value = 0;
      volume.connect(audio.destination);
      source.connect(volume);
      source.start(0, TUNE_MARGIN_SECONDS);
      slide(level());
    } catch {
      // Offline or a browser that cannot read it: the lesson does not need music. Tried again with the next lesson.
      tunes.delete(tune);
    }
  }

  return {
    unlock() {
      if (typeof AudioContext === "undefined") return;
      if (!context) {
        context = new AudioContext();
        volume = context.createGain();
      }
      void context.resume().catch(() => undefined);
    },
    play(tune) {
      // A phone call puts the sound to sleep; the next tap wakes it.
      if (context && context.state !== "running") void context.resume().catch(() => undefined);
      if (wanted === tune) return;
      silence();
      wanted = tune;
      void begin(tune);
    },
    duck(on) {
      quiet = on;
      if (source) slide(level());
    },
    stop: silence,
  };
}
