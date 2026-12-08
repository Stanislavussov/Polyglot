/**
 * Plays the tutor's sentences one after another as they stream in. One audio element for the
 * whole call: iOS lets a page play sound only from an element first started inside a tap.
 */
export interface TalkPlayer {
  /** Call inside the tap that starts the call. */
  unlock(): void;
  enqueue(base64: string | null): void;
  stop(): void;
  playing(): boolean;
  /** Seconds since the current reply began playing, or null when silent. */
  playingForMs(): number | null;
  onIdle(callback: () => void): void;
}

// The shortest valid WAV: playing it inside the tap unlocks the element for later sentences.
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";

export function createTalkPlayer(): TalkPlayer {
  const audio = new Audio();
  const queue: string[] = [];
  let current: string | null = null;
  let startedAt: number | null = null;
  let idle: () => void = () => undefined;

  const release = () => {
    if (current) URL.revokeObjectURL(current);
    current = null;
  };
  const next = () => {
    release();
    const url = queue.shift();
    if (!url) {
      startedAt = null;
      idle();
      return;
    }
    current = url;
    audio.src = url;
    startedAt ??= performance.now();
    audio.play().catch(next);
  };
  audio.addEventListener("ended", next);
  audio.addEventListener("error", () => {
    if (current) next();
  });

  return {
    unlock() {
      audio.src = SILENCE;
      audio.play().catch(() => undefined);
    },
    enqueue(base64) {
      if (!base64) return;
      const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
      queue.push(URL.createObjectURL(new Blob([bytes], { type: "audio/mpeg" })));
      if (!current) next();
    },
    stop() {
      audio.pause();
      for (const url of queue.splice(0)) URL.revokeObjectURL(url);
      release();
      startedAt = null;
    },
    playing: () => current !== null,
    playingForMs: () => (startedAt === null ? null : performance.now() - startedAt),
    onIdle(callback) {
      idle = callback;
    },
  };
}
