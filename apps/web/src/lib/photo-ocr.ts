import type { Worker } from "tesseract.js";
import { OCR_LANGS, OCR_VERSION } from "./ocr-files";
import type { PlacedWord } from "./photo-selection";

const PATH = `/ocr/${OCR_VERSION}`;
/** Below this the reader is guessing at a stain or a drawing. */
const MIN_CONFIDENCE = 30;
const LSTM_ONLY = 1;

/** Where every printed word is, as fractions of the photo. Runs on the learner's device. */
export async function readPhoto(photo: HTMLCanvasElement, lang: string): Promise<PlacedWord[]> {
  const { createWorker } = await import("tesseract.js");
  let worker: Worker | null = null;
  try {
    worker = await createWorker(OCR_LANGS[lang] ?? "eng", LSTM_ONLY, {
      workerPath: `${PATH}/worker.min.js`,
      corePath: PATH,
      langPath: PATH,
      // A blob: worker would need its own hole in the page's CSP.
      workerBlobURL: false,
    });
    const { data } = await worker.recognize(photo, { rotateAuto: false }, { blocks: true, text: false });
    const paragraphs = (data.blocks ?? []).flatMap((block) => block.paragraphs);
    let lineNumber = 0;
    const words = paragraphs.flatMap(({ lines }, paragraph) =>
      lines.flatMap((line) => {
        lineNumber++;
        return line.words.map((word) => ({ ...word, line: lineNumber, paragraph }));
      }),
    );
    return words
      .filter((word) => word.confidence >= MIN_CONFIDENCE && /\p{L}/u.test(word.text))
      .map(({ text, bbox, line, paragraph }) => ({
        text,
        line,
        paragraph,
        box: {
          x: bbox.x0 / photo.width,
          y: bbox.y0 / photo.height,
          width: (bbox.x1 - bbox.x0) / photo.width,
          height: (bbox.y1 - bbox.y0) / photo.height,
        },
      }));
  } finally {
    // Tens of megabytes of memory: a phone needs them back as soon as the photo is read.
    await worker?.terminate();
  }
}
