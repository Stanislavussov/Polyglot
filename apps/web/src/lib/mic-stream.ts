/**
 * One microphone stream for the talk screen, shared by every call on it. iOS Safari can ask
 * for the microphone again when a page opens a new stream after stopping the last one, and
 * testers got a prompt per call; the screen releases it when the learner leaves.
 */
let shared: MediaStream | null = null;

export async function openMicStream(): Promise<MediaStream> {
  if (shared?.getAudioTracks().some((track) => track.readyState === "live")) return shared;
  // Echo cancellation keeps the tutor's own voice out of the learner's turn on a laptop speaker.
  shared = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  return shared;
}

export function releaseMicStream(): void {
  for (const track of shared?.getTracks() ?? []) track.stop();
  shared = null;
}
