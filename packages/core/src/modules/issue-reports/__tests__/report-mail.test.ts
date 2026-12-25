import { describe, expect, it, vi } from "vitest";
import type { MailMessage } from "../../../ports/mail.port.js";
import type { ReportedIssue, ReportedIssueRepository } from "../../../ports/reported-issue.repository.js";
import { withReportMail } from "../report-mail.js";

const issue: ReportedIssue = {
  id: 7,
  userId: 42,
  type: "bug",
  area: "review",
  description: "Card is blank\r\nafter I press Next",
  status: "open",
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

const repositoryReturning = (saved: ReportedIssue): ReportedIssueRepository => ({
  create: vi.fn(async () => saved),
  countComplainers: async () => 0,
});

async function mailFor(saved: ReportedIssue, extras?: Parameters<ReportedIssueRepository["create"]>[3]) {
  const send = vi.fn(async (_message: MailMessage) => {});
  await withReportMail(repositoryReturning(saved), { send }).create(42, saved.type, saved.description, extras);
  expect(send).toHaveBeenCalledTimes(1);
  return send.mock.calls[0]![0];
}

describe("withReportMail", () => {
  it("mails a saved report to support with its whole text and where it came from", async () => {
    const mail = await mailFor(issue);
    expect(mail.to).toBe("support@polyglot.monster");
    expect(mail.subject).toBe("[Bug #7] Card is blank after I press Next");
    expect(mail.text).toContain(issue.description);
    expect(mail.text).toContain("user #42, area: review");
    expect(mail.attachments).toBeUndefined();
  });

  it("shortens a long description in the subject only", async () => {
    const description = "🐛".repeat(200);
    const mail = await mailFor({ ...issue, type: "suggestion", description });
    expect(mail.subject).toBe(`[Suggestion #7] ${"🐛".repeat(80)}…`);
    expect(mail.text).toContain(description);
  });

  it("attaches the screenshot", async () => {
    const bytes = new Uint8Array([1, 2, 3]);
    const mail = await mailFor(issue, { screenshot: { mime: "image/png", bytes } });
    expect(mail.attachments).toEqual([{ filename: "report-7.png", mime: "image/png", bytes }]);
  });

  it("keeps the report when the mail fails, and does not wait for a slow provider", async () => {
    const failing = withReportMail(repositoryReturning(issue), { send: () => Promise.reject(new Error("down")) });
    await expect(failing.create(42, "bug", "x")).resolves.toBe(issue);
    const hanging = withReportMail(repositoryReturning(issue), { send: () => new Promise(() => {}) });
    await expect(hanging.create(42, "bug", "x")).resolves.toBe(issue);
  });

  it("sends nothing for a report that was not saved", async () => {
    const send = vi.fn(async () => {});
    const repository: ReportedIssueRepository = {
      create: () => Promise.reject(new Error("db")),
      countComplainers: async () => 0,
    };
    await expect(withReportMail(repository, { send }).create(42, "bug", "x")).rejects.toThrow("db");
    expect(send).not.toHaveBeenCalled();
  });

  it("leaves the repository as it is without a mail provider", () => {
    const repository = repositoryReturning(issue);
    expect(withReportMail(repository, null)).toBe(repository);
  });
});
