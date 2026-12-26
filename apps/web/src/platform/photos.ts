import type { Photos } from "../client/ports";
import { readPhoto } from "./photo-ocr";
import { preparePhoto } from "./photo-prepare";

export const photos: Photos = {
  async open(file) {
    const { canvas, jpeg, url } = await preparePhoto(file);
    const { width, height } = canvas;
    return {
      jpeg,
      url,
      width,
      height,
      pixels({ x, y, width: across, height: down } = { x: 0, y: 0, width, height }) {
        return canvas.getContext("2d")?.getImageData(x, y, across, down) ?? null;
      },
      async printed(lang) {
        try {
          return await readPhoto(canvas, lang);
        } catch (error) {
          // biome-ignore lint/suspicious/noConsole: the page goes on without the marks, and nothing else would tell why.
          console.warn("photo reader failed", error);
          throw error;
        }
      },
    };
  },
};
