import type { Monster } from "@polyglot/core/learner-profile";
import { monsterColor } from "../lib/monster-art";

/** The part of the drawing that is cut out, larger than its 64-unit box: ears and hair reach outside. */
export const PICTURE_BOX = { x: -6, y: -14, size: 76 };

/** A picture is a document of its own, which the page's colour tokens do not reach. */
export function withColors(text: string): string {
  const styles = getComputedStyle(document.documentElement);
  return text.replace(/var\((--[\w-]+)\)/g, (_, name: string) => styles.getPropertyValue(name).trim());
}

/** A monster's drawing as a bitmap, for the games that paint in a canvas. */
export async function monsterPicture(monster: Monster, inner: string, pixels: number): Promise<HTMLCanvasElement> {
  const color = monsterColor(monster);
  const { x, y, size } = PICTURE_BOX;
  const svg = withColors(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${pixels}" height="${pixels}" viewBox="${x} ${y} ${size} ${size}" color="${color}" fill="${color}">${inner}</svg>`,
  );
  const image = new Image();
  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = reject;
    image.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  });
  const canvas = document.createElement("canvas");
  canvas.width = pixels;
  canvas.height = pixels;
  canvas.getContext("2d")?.drawImage(image, 0, 0, pixels, pixels);
  return canvas;
}
