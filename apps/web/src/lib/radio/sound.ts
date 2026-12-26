/** The noise of the air and the voice in it. */

const NOISE_SECONDS = 3;
const NOISE_LOUDNESS = 0.2;
const PAUSE_BETWEEN_MS = 600;
const SLOW = 0.7;
/** A gain that jumps clicks in the ear. */
const SMOOTH_SECONDS = 0.06;
/** The noise around a caught voice melts away while it speaks, so that it is heard to be the same one. */
const MELT_SECONDS = 0.5;

interface AudioSessionNavigator {
  audioSession?: { type: string };
}

/** Without it an iPhone switched to silent plays nothing of Web Audio, and here the sound is the game. */
function asPlayback(on: boolean): void {
  const { audioSession } = navigator as AudioSessionNavigator;
  if (audioSession) audioSession.type = on ? "playback" : "auto";
}

export class RadioSound {
  private readonly context: AudioContext | null;
  private readonly noise: GainNode | null = null;
  private readonly voice: GainNode | null = null;
  /** A buffer played slower sinks into a bass; an audio element keeps the pitch. */
  private readonly slowly = new Audio();
  private readonly clips = new Map<string, Promise<AudioBuffer | null>>();
  private source: AudioBufferSourceNode | null = null;
  private again: ReturnType<typeof setTimeout> | undefined;
  /** Counts what was asked to be heard: a clip that arrives after the next one was asked for stays silent. */
  private turn = 0;
  /** How many more times the voice will begin again by itself. */
  private repeats = 0;

  /** Make it inside a tap: iOS lets sound out later only when a finger started it. */
  constructor() {
    this.context = typeof AudioContext === "undefined" ? null : new AudioContext();
    if (!this.context) return;
    asPlayback(true);
    this.voice = this.context.createGain();
    this.voice.connect(this.context.destination);
    this.noise = this.air(this.context);
    this.wake();
  }

  /** The knob soon passes from one voice to the next: each is to be there when it comes. */
  prepare(clips: readonly string[]): void {
    for (const clip of clips) void this.load(clip);
  }

  /** The noise of the air, and in it a voice said over and over, first from afar. False when the voice cannot be heard. */
  async seek(clip?: string): Promise<boolean> {
    this.hush();
    this.near(0);
    this.repeats = Number.POSITIVE_INFINITY;
    return clip ? this.play(clip) : true;
  }

  /** The voice now heard is the wanted one: it is not cut short, the noise leaves it, and it says its phrase once more. */
  lock(): void {
    this.repeats = 1;
    this.set(this.voice, 1);
    this.set(this.noise, 0, MELT_SECONDS);
  }

  /** 0 is only noise, 1 only the voice. */
  near(near: number): void {
    this.set(this.noise, NOISE_LOUDNESS * (1 - near * 0.85));
    this.set(this.voice, near * near);
  }

  /** The clip alone, without the noise. */
  async say(clip: string): Promise<boolean> {
    this.hush();
    this.wake();
    this.set(this.voice, 1);
    return this.play(clip);
  }

  async saySlowly(clip: string): Promise<boolean> {
    this.hush();
    this.slowly.src = address(clip);
    // Setting `src` puts the speed back to the default one.
    this.slowly.defaultPlaybackRate = SLOW;
    this.slowly.playbackRate = SLOW;
    this.slowly.preservesPitch = true;
    const { turn } = this;
    try {
      await this.slowly.play();
      return true;
    } catch {
      // Cut short by the next press, which is no failure.
      return turn !== this.turn;
    }
  }

  hush(): void {
    this.turn += 1;
    this.repeats = 0;
    clearTimeout(this.again);
    this.set(this.noise, 0);
    this.source?.stop();
    this.source = null;
    this.slowly.pause();
  }

  wake(): void {
    void this.context?.resume().catch(() => undefined);
  }

  rest(): void {
    this.slowly.pause();
    void this.context?.suspend().catch(() => undefined);
  }

  close(): void {
    this.hush();
    asPlayback(false);
    void this.context?.close().catch(() => undefined);
  }

  private set(gain: GainNode | null, value: number, seconds = SMOOTH_SECONDS): void {
    if (this.context) gain?.gain.setTargetAtTime(value, this.context.currentTime, seconds);
  }

  private async play(clip: string): Promise<boolean> {
    const { turn } = this;
    const buffer = await this.load(clip);
    if (turn !== this.turn) return true;
    if (!buffer || !this.context || !this.voice) return false;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.voice);
    source.onended = () => {
      if (turn !== this.turn || this.repeats === 0) return;
      this.again = setTimeout(() => {
        this.repeats -= 1;
        void this.play(clip);
      }, PAUSE_BETWEEN_MS);
    };
    this.source = source;
    source.start();
    return true;
  }

  private load(clip: string): Promise<AudioBuffer | null> {
    const known = this.clips.get(clip);
    if (known) return known;
    const loading = this.fetchClip(clip).catch(() => {
      this.clips.delete(clip);
      return null;
    });
    this.clips.set(clip, loading);
    return loading;
  }

  private async fetchClip(clip: string): Promise<AudioBuffer | null> {
    const response = await fetch(address(clip));
    if (!response.ok) throw new Error(`No recording ${clip}`);
    return this.context?.decodeAudioData(await response.arrayBuffer()) ?? null;
  }

  /** Soft hiss with a rare crackle, silent until the first search. */
  private air(context: AudioContext): GainNode {
    const buffer = context.createBuffer(1, context.sampleRate * NOISE_SECONDS, context.sampleRate);
    const samples = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < samples.length; i++) {
      last = 0.82 * last + 0.18 * (Math.random() * 2 - 1);
      samples[i] = last * 1.3 + (Math.random() < 0.0004 ? (Math.random() - 0.5) * 1.6 : 0);
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const band = context.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 1300;
    band.Q.value = 0.5;
    const gain = context.createGain();
    gain.gain.value = 0;
    source.connect(band).connect(gain).connect(context.destination);
    source.start();
    return gain;
  }
}

/** The recordings of "Run by the phrase": the same sentences. */
const address = (clip: string): string => `/run/audio/${clip}.mp3`;
