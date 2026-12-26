import type { Recorder } from "../client/ports";
import { startWavRecording } from "./wav-recorder";

export const recorder: Recorder = {
  available: () => typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia !== undefined,
  start: startWavRecording,
};
