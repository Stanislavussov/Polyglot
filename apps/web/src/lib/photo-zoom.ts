export interface Point {
  x: number;
  y: number;
}

/** Past this a phone's photo is only blur, and one word fills the screen. */
export const MAX_ZOOM = 5;

export const clampZoom = (zoom: number): number => Math.min(MAX_ZOOM, Math.max(1, zoom));

export const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

export const between = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** The scroll that keeps `held`, a place in fractions of the photo, under a point of the window it is seen through. */
export function scrollKeeping(held: Point, photo: { width: number; height: number }, under: Point) {
  return { left: held.x * photo.width - under.x, top: held.y * photo.height - under.y };
}
