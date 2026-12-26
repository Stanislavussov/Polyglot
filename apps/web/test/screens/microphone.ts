import { vi } from "vitest";

// A microphone and the sound of a shared window, as loud as the scenario says.

const SLICE_MS = 50;
const RATE = 16_000;

/** 0 is silence; speech is about 0.05. */
export const loud = { microphone: 0, share: 0 };

type Side = keyof typeof loud;

class Track extends EventTarget {
  readyState = "live";
  constructor(readonly side: Side) {
    super();
  }
  stop(): void {
    this.readyState = "ended";
    tell(`> ${this.side} off`);
  }
}
class Stream {
  constructor(readonly tracks: Track[]) {}
  getTracks = () => this.tracks;
  getAudioTracks = () => this.tracks;
}

const tell = (detail: string) => window.dispatchEvent(new CustomEvent("stand-in", { detail }));

class ListeningContext {
  readonly sampleRate = RATE;
  readonly destination = {};
  async resume(): Promise<void> {}
  async close(): Promise<void> {}
  createMediaStreamSource(stream: Stream): object {
    const [track] = stream.tracks;
    return {
      track,
      disconnect() {},
      connect: (to: { heard?: Track }) => {
        to.heard = track;
      },
    };
  }
  createScriptProcessor(): object {
    const processor = {
      heard: undefined as Track | undefined,
      onaudioprocess: null as ((event: object) => void) | null,
      connect: () => {
        timer = setInterval(() => {
          const level = processor.heard?.readyState === "live" ? loud[processor.heard.side] : 0;
          const slice = new Float32Array((RATE * SLICE_MS) / 1000).fill(level);
          processor.onaudioprocess?.({ inputBuffer: { getChannelData: () => slice } });
        }, SLICE_MS);
      },
      disconnect: () => clearInterval(timer),
    };
    let timer: ReturnType<typeof setInterval> | undefined;
    return processor;
  }
}

export interface Ears {
  /** What the browser says when it is asked; the device's own, unless given. */
  microphone?: () => Promise<object>;
  /** Without it the browser cannot give the sound of another window. */
  share?: () => Promise<object>;
}
let given: Stream | null = null;
export const microphoneOf = async (): Promise<object> => new Stream([new Track("microphone")]);
export const shareOf = async (): Promise<object> => (given = new Stream([new Track("share")]));
export const silentShare = async (): Promise<object> => new Stream([]);
/** As the browser's own button "Stop sharing" does. */
export const stopSharing = (): void => void given?.tracks[0]?.dispatchEvent(new Event("ended"));

export function withEars({ microphone = microphoneOf, share }: Ears = {}): void {
  loud.microphone = 0;
  loud.share = 0;
  vi.stubGlobal("AudioContext", ListeningContext);
  const asked = (what: string, answer: () => Promise<object>) => () => {
    tell(`> asks for the ${what}`);
    return answer();
  };
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      getUserMedia: asked("microphone", microphone),
      ...(share ? { getDisplayMedia: asked("share", share) } : {}),
    },
  });
  Object.defineProperty(navigator, "userAgentData", { configurable: true, value: share && { mobile: false } });
}
export const refused = (name: string) => () => Promise.reject(new DOMException("no", name));
