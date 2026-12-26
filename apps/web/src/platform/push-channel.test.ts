import { describe, expect, it } from "vitest";
import { urlB64ToUint8Array } from "./push-channel";

describe("urlB64ToUint8Array", () => {
  it("decodes unpadded base64url", () => {
    expect([...urlB64ToUint8Array("-_8")]).toEqual([0xfb, 0xff]);
  });
});
