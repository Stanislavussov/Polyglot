import type { TutorVoice, TutorVoices } from "../client/voice-ports";

// The shortest valid WAV: playing it inside the tap unlocks the element for later sentences.
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";

/** One audio element for the whole call: iOS lets a page play sound only from an element first started inside a tap. */
function open(): TutorVoice {
  const audio = new Audio();
  const queue: string[] = [];
  let current: string | null = null;
  let paused = false;
  let idle: () => void = () => undefined;

  const release = () => {
    if (current) URL.revokeObjectURL(current);
    current = null;
  };
  const next = () => {
    release();
    const url = queue.shift();
    if (!url) {
      idle();
      return;
    }
    current = url;
    audio.src = url;
    play();
  };
  const play = () => {
    const url = current;
    // A pause that lands before the sound has started rejects play() too; that sentence is not over.
    audio.play().catch(() => {
      if (!paused && current === url) next();
    });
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
      if (!current && !paused) next();
    },
    pause() {
      paused = true;
      audio.pause();
    },
    resume() {
      if (!paused) return;
      paused = false;
      if (current) play();
      else if (queue.length > 0) next();
    },
    stop() {
      paused = false;
      audio.pause();
      for (const url of queue.splice(0)) URL.revokeObjectURL(url);
      release();
    },
    playing: () => current !== null || queue.length > 0,
    onIdle(callback) {
      idle = callback;
    },
  };
}

export const tutorVoices: TutorVoices = { open };
