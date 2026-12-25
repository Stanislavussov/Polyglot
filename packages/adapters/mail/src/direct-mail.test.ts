import { createServer, type Server } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { createDirectMail, directMailFromEnv } from "./direct-mail.js";

const servers: Server[] = [];
afterEach(() => {
  for (const server of servers.splice(0)) server.close();
});

/** A mail server small enough to read: accepts one message, or refuses every recipient. */
async function mailServer(accepts = true) {
  const received: string[] = [];
  const server = createServer((socket) => {
    let inData = false;
    let buffer = "";
    socket.write("220 test\r\n");
    socket.on("data", (chunk) => {
      buffer += chunk.toString();
      if (inData) {
        if (!buffer.endsWith("\r\n.\r\n")) return;
        received.push(buffer);
        buffer = "";
        inData = false;
        socket.write("250 queued\r\n");
        return;
      }
      const command = buffer.trim();
      buffer = "";
      received.push(command);
      if (command === "DATA") {
        inData = true;
        socket.write("354 go\r\n");
      } else if (command === "QUIT") socket.end("221 bye\r\n");
      else if (command.startsWith("RCPT") && !accepts) socket.write("550 no such user\r\n");
      else socket.write("250 ok\r\n");
    });
    socket.on("error", () => {});
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { port: (server.address() as { port: number }).port, received };
}

const message = {
  from: "Reports <reports@example.com>",
  to: "support@example.com",
  subject: "Hi",
  text: "Body text",
  attachments: [{ filename: "s.png", mime: "image/png", bytes: new Uint8Array([1, 2, 3]) }],
};

describe("createDirectMail", () => {
  it("delivers to the recipient domain's mail server", async () => {
    const { port, received } = await mailServer();
    const asked: string[] = [];
    const mailServers = async (domain: string) => {
      asked.push(domain);
      return ["127.0.0.1"];
    };
    await createDirectMail({ heloName: "app.example.com", port, mailServers }).send(message);
    expect(asked).toEqual(["example.com"]);
    expect(received).toContain("EHLO app.example.com");
    expect(received).toContain("MAIL FROM:<reports@example.com>");
    expect(received).toContain("RCPT TO:<support@example.com>");
    const body = received.find((part) => part.includes("Subject: Hi"));
    expect(body).toContain("Body text");
    expect(body).toContain("AQID");
  });

  it("tries the next mail server when the first is down", async () => {
    const { port, received } = await mailServer();
    // The server listens on IPv4 only, so ::1 refuses at once. 127.0.0.2 does so on Linux, but on a Mac it never answers.
    const mailServers = async () => ["::1", "127.0.0.1"];
    await createDirectMail({ heloName: "a.example.com", port, mailServers }).send(message);
    expect(received).toContain("DATA");
  });

  it("rejects when the server refuses the message or the domain has none", async () => {
    const { port } = await mailServer(false);
    const refusing = createDirectMail({ heloName: "a.example.com", port, mailServers: async () => ["127.0.0.1"] });
    await expect(refusing.send(message)).rejects.toThrow("550");
    const nowhere = createDirectMail({ heloName: "a.example.com", mailServers: async () => [] });
    await expect(nowhere.send(message)).rejects.toThrow("no mail server for example.com");
  });
});

describe("directMailFromEnv", () => {
  it("is on only when switched on", () => {
    expect(directMailFromEnv({})).toBeNull();
    expect(directMailFromEnv({ REPORT_MAIL: "off" })).toBeNull();
    expect(directMailFromEnv({ REPORT_MAIL: "on" })).not.toBeNull();
  });
});
