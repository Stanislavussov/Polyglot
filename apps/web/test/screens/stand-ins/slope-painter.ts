/** In place of the slope drawn on a canvas: the ride itself is the real one. */
export async function loadPainter(): Promise<object> {
  return { size() {}, draw() {}, cheer() {}, answered() {}, room: null };
}
