import { PassThrough } from "node:stream";
import type { FastifyInstance } from "fastify";
import type { WebServices } from "../services.js";

/** Under nginx's 60 seconds of silence, after which it would cut the connection. */
const HEARTBEAT_MS = 25_000;
/** Far more tabs than anyone looks at; a script must not pile up connections. */
const MAX_PAGES = 20;
/** After a deploy every open page comes back: spread over ten seconds, not all at once. */
const reconnectMs = () => 2000 + Math.floor(Math.random() * 10_000);

/** Server-Sent Events: the page holds one connection and gets the learner's stamp now and at every change. */
export function friendLiveRoutes(app: FastifyInstance, services: WebServices): void {
  const open = new Set<PassThrough>();
  // Otherwise closing the server waits for pages that never leave.
  app.addHook("preClose", async () => {
    for (const stream of open) stream.end();
  });

  // No database here, ever (see the session guard): the connection lasts as long as the page.
  app.get("/api/friends/live", { logLevel: "warn" }, async (request, reply) => {
    const { friendNews } = services;
    const { learnerId } = request;
    if (friendNews.openPages(learnerId) >= MAX_PAGES) return reply.status(429).send({ code: "too_many_pages" });

    const stream = new PassThrough();
    const send = (text: string) => {
      if (!stream.writableEnded) stream.write(text);
    };
    const sendStamp = () => send(`data: ${friendNews.stampOf(learnerId)}\n\n`);
    const stopListening = friendNews.listen(learnerId, sendStamp);
    const heartbeat = setInterval(send, HEARTBEAT_MS, ":\n\n");
    open.add(stream);
    reply.raw.once("close", () => {
      clearInterval(heartbeat);
      stopListening();
      open.delete(stream);
      stream.destroy();
    });
    send(`retry: ${reconnectMs()}\n`);
    sendStamp();
    return (
      reply
        .header("content-type", "text/event-stream; charset=utf-8")
        .header("cache-control", "no-store")
        // nginx buffers proxied replies by default, which would hold the news back.
        .header("x-accel-buffering", "no")
        .send(stream)
    );
  });
}
