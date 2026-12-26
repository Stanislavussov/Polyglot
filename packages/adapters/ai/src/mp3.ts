import { createMp3Encoder } from "wasm-media-encoders";

/** Raw speech is one channel of signed 16-bit little-endian; the rate is this one unless the answer names another. */
const SAMPLE_RATE = 24_000;
const BYTES_PER_SAMPLE = 2;
/** Transparent for a single voice at this rate, about 8 KB a second. */
const BITRATE = 64;

/** Encodes raw speech to mp3 in process, which keeps ffmpeg out of the images. */
export async function pcmToMp3(pcm: Uint8Array, sampleRate = SAMPLE_RATE): Promise<Uint8Array> {
  const view = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  const samples = Float32Array.from(
    { length: Math.floor(pcm.byteLength / BYTES_PER_SAMPLE) },
    (_, i) => view.getInt16(i * BYTES_PER_SAMPLE, true) / 32_768,
  );
  const encoder = await createMp3Encoder();
  encoder.configure({ sampleRate, channels: 1, bitrate: BITRATE });
  // Each call answers with a view of the same memory, so the first part is copied before the second call.
  const body = encoder.encode([samples]).slice();
  const tail = encoder.finalize();
  const mp3 = new Uint8Array(body.length + tail.length);
  mp3.set(body);
  mp3.set(tail, body.length);
  return mp3;
}
