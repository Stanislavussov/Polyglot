/** A report sent through the bot's /report dialog is saved once and mailed to support once. */
import { reportedIssueRepository } from "@polyglot/adapter-db";
import { type MailMessage, withReportMail } from "@polyglot/core";
import { expect, it, vi } from "vitest";
import { arrangeOnboardedTranslator } from "../../test-helpers/integration/arrange.js";
import { callbackQueryUpdate, createBotHarness, messageUpdate } from "../../test-helpers/integration/bot-harness.js";
import { uniqueTelegramId } from "../../test-helpers/integration/id-factory.js";

it("mails a report from the bot dialog to support", async () => {
  // Arrange
  const send = vi.fn(async (_message: MailMessage) => {});
  const harness = createBotHarness();
  harness.services.reportedIssueRepository = withReportMail(reportedIssueRepository, { send });
  const id = uniqueTelegramId();
  const userId = await arrangeOnboardedTranslator(id);
  const tap = (data: string) => harness.dispatch(callbackQueryUpdate({ chatId: id, fromId: id, messageId: 1, data }));
  const say = (text: string) => harness.dispatch(messageUpdate({ chatId: id, fromId: id, text }));

  // Act
  await say("/report");
  await tap("report:type:suggestion");
  await say("Please add dark cards");
  expect(send).not.toHaveBeenCalled();
  await tap("report:send");

  // Assert
  const issues = await reportedIssueRepository.findByUser(userId);
  expect(issues).toHaveLength(1);
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0]![0]).toMatchObject({
    to: "support@polyglot.monster",
    subject: `[Suggestion #${issues[0]!.id}] Please add dark cards`,
  });
});
