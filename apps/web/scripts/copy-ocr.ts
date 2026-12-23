import { copyFileSync, mkdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { OCR_LANGS, OCR_VERSION } from "../src/lib/ocr-files.ts";

// The text reader of "words from a photo" is served from our own origin, not its default CDN: the page's
// CSP allows no other, and a learner's visit is not announced to a third party. A learner downloads the
// engine (about 4 MB) and one language (1-3 MB) with their first photo, never with the page.
const OCR_ROOT = fileURLToPath(new URL("../public/ocr", import.meta.url));
const OUT_DIR = join(OCR_ROOT, OCR_VERSION);
const CORES = [
  "tesseract-core-lstm.wasm.js",
  "tesseract-core-simd-lstm.wasm.js",
  "tesseract-core-relaxedsimd-lstm.wasm.js",
];

const require = createRequire(import.meta.url);
const engine = require.resolve("tesseract.js/package.json");
const core = dirname(createRequire(engine).resolve("tesseract.js-core/package.json"));

rmSync(OCR_ROOT, { recursive: true, force: true });
mkdirSync(OUT_DIR, { recursive: true });

copyFileSync(join(dirname(engine), "dist/worker.min.js"), join(OUT_DIR, "worker.min.js"));
for (const file of CORES) copyFileSync(join(core, file), join(OUT_DIR, file));
for (const code of Object.values(OCR_LANGS)) {
  const data = dirname(require.resolve(`@tesseract.js-data/${code}/package.json`));
  copyFileSync(join(data, "4.0.0_best_int", `${code}.traineddata.gz`), join(OUT_DIR, `${code}.traineddata.gz`));
}

process.stdout.write(`ocr: copied the engine and ${Object.keys(OCR_LANGS).length} languages\n`);
