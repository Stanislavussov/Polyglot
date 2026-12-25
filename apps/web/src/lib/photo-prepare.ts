/** Small print stays readable at this size, and the file stays well under the server's limit. */
const MAX_SIDE = 2000;
const JPEG_QUALITY = 0.85;

export function fitWithin(width: number, height: number, maxSide: number): { width: number; height: number } {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export interface PreparedPhoto {
  canvas: HTMLCanvasElement;
  jpeg: Blob;
  url: string;
}

/** The photo upright and shrunk. Redrawing it also drops the place and device a camera writes into the file. */
export async function preparePhoto(file: Blob): Promise<PreparedPhoto> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const canvas = document.createElement("canvas");
  Object.assign(canvas, fitWithin(bitmap.width, bitmap.height, MAX_SIDE));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no canvas");
  // A transparent screenshot would turn black in a JPEG.
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const jpeg = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY));
  if (!jpeg) throw new Error("photo not encoded");
  return { canvas, jpeg, url: canvas.toDataURL("image/jpeg", JPEG_QUALITY) };
}
