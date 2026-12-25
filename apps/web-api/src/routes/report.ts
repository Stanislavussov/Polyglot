import {
  afterComplaint,
  checkScreenshot,
  ISSUE_AREAS,
  ISSUE_DESCRIPTION_MAX_LENGTH,
  ISSUE_SCREENSHOT_MAX_BYTES,
  type IssueScreenshot,
  logger,
} from "@polyglot/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import type { WebServices } from "../services.js";

// base64 grows a file by a third; the rest is room for the JSON around it.
const BODY_LIMIT = Math.ceil((ISSUE_SCREENSHOT_MAX_BYTES * 4) / 3) + 64 * 1024;

const contentRefOf = ({ ref, hash }: { ref: string; hash: string }) => `${ref}@${hash}`;

const bodySchema = z
  .object({
    type: z.enum(["bug", "suggestion", "other"]),
    // Optional so a page loaded before the area picker shipped can still send its report.
    area: z.enum(ISSUE_AREAS).optional(),
    description: z.string().trim().min(1).max(ISSUE_DESCRIPTION_MAX_LENGTH),
    screenshot: z.string().min(1).max(BODY_LIMIT).optional(),
    /** An exercise of a lesson and the version the learner saw. */
    content: z
      .object({
        ref: z.string().regex(/^[a-z]{2}\.[a-z]+\.[a-z0-9-]+#[a-z0-9/]{1,20}$/),
        hash: z.string().regex(/^[a-z0-9]{1,20}$/),
      })
      .optional(),
  })
  .strict();

// Lands in the same table as the bot's /report-issue, where the admin panel reads it.
export function reportRoutes(app: FastifyInstance, services: WebServices): void {
  // Each report may carry megabytes into the database, so a loop cannot be allowed to fill it.
  const limits = { bodyLimit: BODY_LIMIT, config: { rateLimit: { max: 10, timeWindow: "1 hour" } } };
  app.post("/api/report", limits, async (request, reply) => {
    const parsed = bodySchema.safeParse(request.body);
    if (!parsed.success) return reply.status(400).send({ code: "invalid_report" });
    const { type, area, description, screenshot, content } = parsed.data;
    let picture: IssueScreenshot | undefined;
    if (screenshot) {
      const bytes = new Uint8Array(Buffer.from(screenshot, "base64"));
      const check = checkScreenshot(bytes);
      if (!check.ok) return reply.status(400).send({ code: "invalid_screenshot", reason: check.reason });
      picture = { mime: check.mime, bytes };
    }
    const userId = request.learner.id;
    await services.reportedIssueRepository.create(userId, type, description, {
      ...(area ? { area } : {}),
      ...(picture ? { screenshot: picture } : {}),
      ...(content ? { contentRef: contentRefOf(content) } : {}),
    });
    if (content) {
      await afterComplaint(services, content, (since) =>
        services.reportedIssueRepository.countComplainers(contentRefOf(content), since),
      );
    }
    logger.info({ userId, type, area, screenshot: picture !== undefined, channel: "web" }, "User submitted a report");
    return reply.status(204).send();
  });
}
