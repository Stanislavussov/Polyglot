/** In the URL, so the service worker may keep these files for ever; raise it with the tesseract.js version. */
export const OCR_VERSION = "v7";

/** Our language codes to Tesseract's. A page in another language is read with the English letters. */
export const OCR_LANGS: Record<string, string> = {
  en: "eng",
  ru: "rus",
  cs: "ces",
  de: "deu",
  fr: "fra",
  es: "spa",
  it: "ita",
  pt: "por",
  uk: "ukr",
  pl: "pol",
  kk: "kaz",
};
