import type { Speakers } from "../client/ports";
import { soundUrl } from "./player";

// The shortest valid WAV: playing it inside the tap unlocks the element for the sounds that follow.
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";

export const speakers: Speakers = {
  open() {
    const audio = new Audio();
    let onOver = () => {};
    // A pause too: a phone call or another player ends the sound without an "ended".
    audio.onended = audio.onpause = () => onOver();
    return {
      unlock() {
        audio.src = SILENCE;
        audio.play().catch(() => undefined);
      },
      async play(sound, over) {
        audio.src = soundUrl(sound);
        await audio.play();
        onOver = over;
        // A very short word can be over before anyone listens for its end.
        if (audio.paused) over();
      },
      stop: () => audio.pause(),
    };
  },
};
