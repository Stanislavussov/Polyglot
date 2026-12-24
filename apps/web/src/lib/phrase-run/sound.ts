/** The recordings and the short signals of the run and of the slope. */

export const HOST_LINES = ["start", "streak", "good1", "good2", "good3", "again", "win", "over"] as const;
export type HostLine = (typeof HOST_LINES)[number];

interface Tone {
  from: number;
  to?: number;
  seconds: number;
  volume?: number;
  type?: OscillatorType;
  after?: number;
}

export class RunSound {
  private readonly context: AudioContext | null;
  private readonly clips = new Map<string, Promise<AudioBuffer | null>>();
  private now: { source: AudioBufferSourceNode | null } | null = null;

  private next: string | null = null;

  /** Make it inside a tap: iOS lets sound out later only when a finger started it. */
  constructor(
    private readonly speaks: boolean,
    private on = true,
    private readonly folder = "/run/audio",
  ) {
    this.context = typeof AudioContext === "undefined" ? null : new AudioContext();
    this.wake();
  }

  wake(): void {
    void this.context?.resume().catch(() => undefined);
  }

  rest(): void {
    void this.context?.suspend().catch(() => undefined);
  }

  /** Heard at once: a phrase being said stops in the middle. */
  turn(on: boolean): void {
    this.on = on;
    if (!on) this.hush();
  }

  /** Clips on their way when the game begins; one that fails to load is simply not heard. */
  prepare(clips: readonly string[]): void {
    if (this.speaks) for (const clip of clips) void this.load(clip);
  }

  /** The host never cuts a phrase short: what comes meanwhile waits, and only the last of it is said. */
  say(clip: HostLine | (string & {})): void {
    if (!this.speaks || !this.on) return;
    if (this.now) this.next = clip;
    else void this.play(clip);
  }

  /** What the learner asked to hear comes at once, even with the sound of the run off. */
  sayNow(clip: string): void {
    this.hush();
    this.wake();
    void this.play(clip);
  }

  hush(): void {
    this.next = null;
    const playing = this.now;
    this.now = null;
    playing?.source?.stop();
  }

  tone({ from, to = from, seconds, volume = 0.05, type = "sine", after = 0 }: Tone): void {
    const { context } = this;
    if (!context || !this.on) return;
    const start = context.currentTime + after;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, start + seconds);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + seconds);
  }

  close(): void {
    this.hush();
    void this.context?.close().catch(() => undefined);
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
    const response = await fetch(`${this.folder}/${clip}.mp3`);
    if (!response.ok || !this.context) return null;
    return this.context.decodeAudioData(await response.arrayBuffer());
  }

  private async play(clip: string): Promise<void> {
    const mine: { source: AudioBufferSourceNode | null } = { source: null };
    this.now = mine;
    const buffer = await this.load(clip);
    if (this.now !== mine) return;
    if (!buffer || !this.context) {
      this.finish();
      return;
    }
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.context.destination);
    source.onended = () => {
      if (this.now === mine) this.finish();
    };
    mine.source = source;
    source.start();
  }

  private finish(): void {
    const next = this.next;
    this.now = null;
    this.next = null;
    if (next) void this.play(next);
  }
}
