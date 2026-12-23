export interface KidsVoice {
  /** Call inside a tap: iOS plays sound later only from an element first started by a finger. */
  unlock(): void;
  /** Rejects when a clip cannot be loaded: without the voice there is no game. */
  load(clips: readonly string[]): Promise<void>;
  /** Says the clips in turn. Resolves when the last one ends or something else is said instead. */
  say(clips: readonly string[]): Promise<void>;
  stop(): void;
}

const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";
/** A phone call or the lock screen can swallow the `ended` event; the game must not wait for it for ever. */
const LONGEST_CLIP_MS = 6000;

export function createKidsVoice(): KidsVoice {
  const audio = new Audio();
  const urls = new Map<string, string>();
  let turn = 0;
  let finish: () => void = () => undefined;

  // Fetched whole, not streamed by the element: its range requests get a 206, which the service worker cannot cache.
  const fetchClip = async (clip: string): Promise<void> => {
    if (urls.has(clip)) return;
    const response = await fetch(`/kids/audio/${clip}.mp3`);
    if (!response.ok) throw new Error(`No kids clip: ${clip}`);
    urls.set(clip, URL.createObjectURL(await response.blob()));
  };
  const playOne = (url: string): Promise<void> =>
    new Promise((resolve) => {
      const timer = setTimeout(resolve, LONGEST_CLIP_MS);
      finish = () => {
        clearTimeout(timer);
        resolve();
      };
      audio.onended = finish;
      audio.onerror = finish;
      audio.src = url;
      audio.play().catch(finish);
    });
  const stop = (): void => {
    turn += 1;
    audio.onended = null;
    audio.onerror = null;
    audio.pause();
    finish();
  };

  return {
    unlock() {
      audio.src = SILENCE;
      audio.play().catch(() => undefined);
    },
    async load(clips) {
      await Promise.all(clips.map(fetchClip));
    },
    async say(clips) {
      stop();
      const mine = turn;
      for (const clip of clips) {
        const url = urls.get(clip);
        if (url) await playOne(url);
        if (turn !== mine) return;
      }
    },
    stop,
  };
}
