import type { Worker } from "tesseract.js";
import { OCR_LANGS, OCR_VERSION } from "../lib/ocr-files";
import { readingOrder } from "../lib/photo-layout";
import type { PlacedWord } from "../lib/photo-selection";

const PATH = `/ocr/${OCR_VERSION}`;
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
    const lines = (data.blocks ?? []).flatMap(({ paragraphs }) => paragraphs.flatMap((paragraph) => paragraph.lines));
    return readingOrder(
      lines.map(({ words }) =>
        words.map(({ text, confidence, bbox }) => ({
          text,
          confidence,
          box: {
            x: bbox.x0 / photo.width,
            y: bbox.y0 / photo.height,
            width: (bbox.x1 - bbox.x0) / photo.width,
            height: (bbox.y1 - bbox.y0) / photo.height,
          },
        })),
      ),
      photo,
    );
  } finally {
    // Tens of megabytes of memory: a phone needs them back as soon as the photo is read.
    await worker?.terminate();
  }
}
