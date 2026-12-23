/** The speaker beside a word. Nothing is asked of the server until it is pressed. */
import { ask, type Failure } from "./messages.js";

const SVG = "http://www.w3.org/2000/svg";

export function speakerIcon(): SVGSVGElement {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  for (const d of ["M11 5 6 9H3v6h3l5 4z", "M15.5 8.5a5 5 0 0 1 0 7", "M18.5 5.5a9 9 0 0 1 0 13"]) {
    const path = document.createElementNS(SVG, "path");
    path.setAttribute("d", d);
    svg.append(path);
  }
  return svg;
}

let output: AudioContext | undefined;

/** Plays the word; a second press replays the same sound without a second request. */
export function createPlayer(token: string): () => Promise<Failure | null> {
  let sound: AudioBuffer | undefined;
  return async () => {
    // Web Audio, not an <audio> element: the rules of the page being read may forbid media, and would apply to it.
    // Opened before the first wait, while the press still counts as the learner's wish to hear something.
    output ??= new AudioContext();
    void output.resume();
    if (!sound) {
      const answer = await ask<string>({ type: "speak", token });
      if (!answer.ok) return answer.error === "errGeneral" ? "errSpeech" : answer.error;
      try {
        const bytes = Uint8Array.from(atob(answer.value), (char) => char.charCodeAt(0));
        sound = await output.decodeAudioData(bytes.buffer);
      } catch {
        return "errSpeech";
      }
    }
    const source = output.createBufferSource();
    source.buffer = sound;
    source.connect(output.destination);
    source.start();
    return null;
  };
}
