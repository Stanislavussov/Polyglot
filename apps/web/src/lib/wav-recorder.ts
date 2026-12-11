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

/**
 * Averages each output sample over the input samples it stands for: picking one in three let
 * hiss above 8 kHz fold back into the voice band, which the transcriber hears as noise.
 */
export function downsample(chunks: Float32Array[], from: number): Int16Array {
  const all = new Float32Array(chunks.reduce((sum, c) => sum + c.length, 0));
  let at = 0;
  for (const chunk of chunks) {
    all.set(chunk, at);
    at += chunk.length;
  }
  const ratio = from / TARGET_RATE;
  const out = new Int16Array(Math.floor(all.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.max(start + 1, Math.min(all.length, Math.floor((i + 1) * ratio)));
    let sum = 0;
    for (let j = start; j < end; j++) sum += all[j] ?? 0;
    const sample = Math.max(-1, Math.min(1, sum / (end - start)));
    out[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  }
  return out;
}

function encodeWav(samples: Int16Array): Blob {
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
  // Echo cancellation keeps the tutor's own voice out of the learner's turn on a laptop speaker.
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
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
      for (const track of stream.getTracks()) track.stop();
      void context.close();
    },
  };
}
