import { systemSettingsRepository } from "@polyglot/adapter-db";
import { notificationSettingsSchema } from "@polyglot/admin-contracts";
import { FALLBACK_NOTIFICATIONS } from "@polyglot/core";
import type { FastifyInstance, FastifyRequest } from "fastify";

export async function notificationRoutes(app: FastifyInstance) {
  app.get("/notifications", async () => {
    // Parsed: a stored row may still hold a setting that is gone, and the page shows whatever comes.
    const stored = notificationSettingsSchema.safeParse(await systemSettingsRepository.get("notifications"));
    return stored.data ?? FALLBACK_NOTIFICATIONS;
  });

  app.put("/notifications", async (request: FastifyRequest) => {
    const body = notificationSettingsSchema.parse(request.body);
    await systemSettingsRepository.set("notifications", body);
    return body;
  });
}
