import { afterEach, describe, expect, it, vi } from "vitest";
import { openMicStream, releaseMicStream } from "./mic-stream";

function fakeStream() {
  const track = { readyState: "live", stop: vi.fn(() => (track.readyState = "ended")) };
  return { track, stream: { getTracks: () => [track], getAudioTracks: () => [track] } as unknown as MediaStream };
}

function stubMic() {
  const getUserMedia = vi.fn(async () => fakeStream().stream);
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
  return getUserMedia;
}

afterEach(() => {
  releaseMicStream();
  vi.unstubAllGlobals();
});

describe("mic stream", () => {
  it("asks for the microphone once for back-to-back calls", async () => {
    const getUserMedia = stubMic();
    const first = await openMicStream();
    const second = await openMicStream();
    expect(second).toBe(first);
    expect(getUserMedia).toHaveBeenCalledTimes(1);
  });

  it("asks again once released, and turns the microphone off on release", async () => {
    const getUserMedia = stubMic();
    const first = await openMicStream();
    releaseMicStream();
    expect(first.getAudioTracks()[0]?.readyState).toBe("ended");
    await openMicStream();
    expect(getUserMedia).toHaveBeenCalledTimes(2);
  });

  it("asks again when the system took the microphone away", async () => {
    const getUserMedia = stubMic();
    const first = await openMicStream();
    first.getAudioTracks()[0]?.stop();
    await openMicStream();
    expect(getUserMedia).toHaveBeenCalledTimes(2);
  });
});
