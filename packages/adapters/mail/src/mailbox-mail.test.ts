import { createServer, type Server } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { createMailboxMail, mailboxMailFromEnv } from "./mailbox-mail.js";

const servers: Server[] = [];
afterEach(() => {
  for (const server of servers.splice(0)) server.close();
});

/** Asks for a password, then takes one message. */
async function mailbox(): Promise<{ port: number; received: string[] }> {
  const received: string[] = [];
  const server = createServer((socket) => {
    let body = false;
    socket.write("220 test\r\n");
    socket.on("data", (chunk) => {
      const text = chunk.toString();
      received.push(text);
      if (body) {
        if (!text.endsWith("\r\n.\r\n")) return;
        body = false;
        socket.write("250 queued\r\n");
      } else if (text.startsWith("EHLO")) socket.write("250-test\r\n250 AUTH PLAIN\r\n");
      else if (text.startsWith("AUTH")) socket.write("235 ok\r\n");
      else if (text.startsWith("DATA")) {
        body = true;
        socket.write("354 go\r\n");
      } else if (text.startsWith("QUIT")) socket.end("221 bye\r\n");
      else socket.write("250 ok\r\n");
    });
    socket.on("error", () => {});
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (typeof address !== "object" || !address) throw new Error("no port");
  return { port: address.port, received };
}

describe("createMailboxMail", () => {
  it("signs in, sends as the mailbox and points answers at the public address", async () => {
    const { port, received } = await mailbox();
    const mail = createMailboxMail(`smtp://post%40shop.test:p%40ss%3Aword@127.0.0.1:${port}`);

    await mail.send({ from: "Shop <support@shop.test>", to: "buyer@example.com", subject: "Order", text: "Thanks" });

    const login = received.find((line) => line.startsWith("AUTH PLAIN"))?.split(" ")[2] ?? "";
    expect(Buffer.from(login, "base64").toString()).toBe("\0post@shop.test\0p@ss:word");
    const all = received.join("");
    expect(all).toContain("MAIL FROM:<post@shop.test>");
    expect(all).toContain("RCPT TO:<buyer@example.com>");
    expect(all).toMatch(/Reply-To: Shop <support@shop\.test>/);
  });

  it("refuses an address that is not a mail server's", () => {
    expect(() => createMailboxMail("https://shop.test")).toThrow("SMTP_URL");
  });

  it("is off without a mailbox", () => {
    expect(mailboxMailFromEnv({})).toBeNull();
    expect(mailboxMailFromEnv({ SMTP_URL: "smtps://a%40b.cz:x@mail.test" })).not.toBeNull();
  });
});
