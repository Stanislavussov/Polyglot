import { openMicStream } from "./mic-stream";

// The transcription provider takes ogg/mp3/wav, while MediaRecorder gives webm (Chrome)
// or mp4 (Safari). Recording raw PCM and writing a WAV ourselves works in every browser.
const TARGET_RATE = 16_000;

export interface WavRecording {
  stop(): Promise<Blob>;
  cancel(): void;
  /** How loud the latest slice was, 0 (silence) to 1, for the live wave. */
  level(): number;
}

// Speech sits around 0.02–0.2 RMS; the square root lifts quiet voices so the wave still moves.
export function loudness(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (const sample of samples) sum += sample * sample;
  return Math.min(1, Math.sqrt(Math.sqrt(sum / samples.length)) * 1.6);
}

// Everything above this would fold back below 8 kHz at the 16 kHz rate.
const CUTOFF_HZ = 7_000;
// Filter reach, in output samples each side: wide enough to be flat to ~6 kHz and silent by 8 kHz.
const REACH = 12;
// A 44.1 kHz microphone puts output samples between input ones; this many offsets are precomputed.
const PHASES = 32;

/** Low-pass weights for an output sample sitting `offset` (0–1) past an input sample; they sum to 1. */
function kernel(ratio: number, from: number, offset: number): Float32Array {
  const half = Math.ceil(REACH * ratio);
  const weights = new Float32Array(half * 2);
  let sum = 0;
  for (let k = 0; k < weights.length; k++) {
    const distance = k - half + 1 - offset;
    const x = (2 * CUTOFF_HZ * distance) / from;
    const sinc = x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
    const weight = sinc * 0.5 * (1 + Math.cos((Math.PI * distance) / (REACH * ratio)));
    weights[k] = Math.abs(distance) < REACH * ratio ? weight : 0;
    sum += weights[k] ?? 0;
  }
  return weights.map((weight) => weight / sum);
}

/**
 * Brings the microphone's rate down to 16 kHz through a real low-pass filter. Averaging
 * neighbouring samples let half of the 8–12 kHz hiss of "s" and "sh" fold onto 4–8 kHz, where
 * the transcriber tells consonants and word endings apart.
 */
export function downsample(chunks: Float32Array[], from: number): Int16Array {
  const all = new Float32Array(chunks.reduce((sum, c) => sum + c.length, 0));
  let at = 0;
  for (const chunk of chunks) {
    all.set(chunk, at);
    at += chunk.length;
  }
  const toInt16 = (value: number) => {
    const sample = Math.max(-1, Math.min(1, value));
    return sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  };
  // A microphone already at 16 kHz or below (some Bluetooth headsets) has nothing to filter out.
  if (from <= TARGET_RATE) return Int16Array.from(all, toInt16);

  const ratio = from / TARGET_RATE;
  const half = Math.ceil(REACH * ratio);
  const kernels = Array.from({ length: PHASES }, (_, phase) => kernel(ratio, from, phase / PHASES));
  const out = new Int16Array(Math.floor(all.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const centre = (i + 0.5) * ratio - 0.5;
    let base = Math.floor(centre);
    let phase = Math.round((centre - base) * PHASES);
    if (phase === PHASES) {
      phase = 0;
      base += 1;
    }
    const weights = kernels[phase] ?? new Float32Array(0);
    const first = base - half + 1;
    let sum = 0;
    for (let k = Math.max(0, -first); k < weights.length && first + k < all.length; k++) {
      sum += (all[first + k] ?? 0) * (weights[k] ?? 0);
    }
    out[i] = toInt16(sum);
  }
  return out;
}

export function encodeWav(samples: Int16Array): Blob {
  const header = new DataView(new ArrayBuffer(44));
  const write = (at: number, text: string) => {
    for (let i = 0; i < text.length; i++) header.setUint8(at + i, text.charCodeAt(i));
  };
  const dataBytes = samples.length * 2;
  write(0, "RIFF");
  header.setUint32(4, 36 + dataBytes, true);
  write(8, "WAVE");
  write(12, "fmt ");
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true);
  header.setUint16(22, 1, true);
  header.setUint32(24, TARGET_RATE, true);
  header.setUint32(28, TARGET_RATE * 2, true);
  header.setUint16(32, 2, true);
  header.setUint16(34, 16, true);
  write(36, "data");
  header.setUint32(40, dataBytes, true);
  return new Blob([header.buffer, samples.buffer as ArrayBuffer], { type: "audio/wav" });
}

export async function startWavRecording(): Promise<WavRecording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const context = new AudioContext();
  const source = context.createMediaStreamSource(stream);
  // ScriptProcessorNode is deprecated but needs no separate worklet module, which the CSP would have to allow.
  const processor = context.createScriptProcessor(4096, 1, 1);
  const chunks: Float32Array[] = [];
  let latest = 0;
  processor.onaudioprocess = (event) => {
    const slice = new Float32Array(event.inputBuffer.getChannelData(0));
    chunks.push(slice);
    latest = loudness(slice);
  };
  source.connect(processor);
  processor.connect(context.destination);

  const release = () => {
    processor.disconnect();
    source.disconnect();
    for (const track of stream.getTracks()) track.stop();
    void context.close();
  };

  return {
    async stop() {
      release();
      return encodeWav(downsample(chunks, context.sampleRate));
    },
    cancel: release,
    level: () => latest,
  };
}

/** An open microphone for a conversation: the learner's speech is cut into turns without re-asking for the mic. */
export interface TalkMic {
  level(): number;
  /** Everything heard since the last take or drop, as WAV, with its length in seconds. */
  take(): { wav: Blob; seconds: number } | null;
  /** Forget what was heard (the tutor was talking, or the learner was silent). */
  drop(): void;
  close(): void;
}

// About a third of a second kept from before the voice crossed the threshold: the first
// syllable is quieter than the rest and would otherwise be clipped off the transcript.
const PRE_ROLL_CHUNKS = 4;

export async function startTalkMic(): Promise<TalkMic> {
  const stream = await openMicStream();
  const context = new AudioContext();
  const source = context.createMediaStreamSource(stream);
  const processor = context.createScriptProcessor(4096, 1, 1);
  let chunks: Float32Array[] = [];
  let latest = 0;
  processor.onaudioprocess = (event) => {
    const slice = new Float32Array(event.inputBuffer.getChannelData(0));
    chunks.push(slice);
    latest = loudness(slice);
  };
  source.connect(processor);
  processor.connect(context.destination);

  return {
    level: () => latest,
    take() {
      const taken = chunks;
      chunks = [];
      const samples = downsample(taken, context.sampleRate);
      return samples.length === 0 ? null : { wav: encodeWav(samples), seconds: samples.length / TARGET_RATE };
    },
    drop() {
      chunks = chunks.slice(-PRE_ROLL_CHUNKS);
    },
    close() {
      processor.disconnect();
      source.disconnect();
      void context.close();
    },
  };
}
