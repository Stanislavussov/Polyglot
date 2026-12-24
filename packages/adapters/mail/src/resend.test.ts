import { describe, expect, it, vi } from "vitest";
import { createResendMail, resendFromEnv } from "./resend.js";

const message = { from: "a@example.com", to: "b@example.com", subject: "Hi", text: "Body" };

describe("createResendMail", () => {
  it("posts the message with the key and a base64 attachment", async () => {
    const http = vi.fn<typeof fetch>(async () => new Response("{}", { status: 200 }));
    await createResendMail("re_key", http).send({
      ...message,
      attachments: [{ filename: "s.png", mime: "image/png", bytes: new Uint8Array([1, 2, 3]) }],
    });
    const [url, init] = http.mock.calls[0]!;
    expect(url).toBe("https://api.resend.com/emails");
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer re_key");
    expect(JSON.parse(String(init?.body))).toEqual({
      ...message,
      attachments: [{ filename: "s.png", content_type: "image/png", content: "AQID" }],
    });
  });

  it("rejects when Resend refuses the message", async () => {
    const http = async () => new Response("domain is not verified", { status: 403 });
    await expect(createResendMail("re_key", http).send(message)).rejects.toThrow("resend 403: domain is not verified");
  });
});

describe("resendFromEnv", () => {
  it("is off without a key", () => {
    expect(resendFromEnv({})).toBeNull();
    expect(resendFromEnv({ RESEND_API_KEY: " " })).toBeNull();
    expect(resendFromEnv({ RESEND_API_KEY: "re_key" })).not.toBeNull();
  });
});
