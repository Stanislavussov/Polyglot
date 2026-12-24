import { errorFields, logEvent } from "../../observability/events.js";
import type { MailMessage, MailPort } from "../../ports/mail.port.js";
import type {
  IssueReportExtras,
  ReportedIssue,
  ReportedIssueRepository,
} from "../../ports/reported-issue.repository.js";

/** The public support address; the domain's registrar forwards it to the team's inbox. */
const SUPPORT_MAILBOX = "support@polyglot.monster";
// Not the support address itself: a mailbox that receives mail from its own address may file it as spoofed.
const REPORT_SENDER = "Polyglot reports <reports@polyglot.monster>";

const SUBJECT_TEXT_MAX = 80;

const TYPE_LABEL = { bug: "Bug", suggestion: "Suggestion", other: "Other" } as const;

function reportMail(issue: ReportedIssue, screenshot: IssueReportExtras["screenshot"]): MailMessage {
  // A line break inside a mail subject is refused by providers (header injection).
  const summary = [...issue.description.replace(/\s+/g, " ").trim()];
  const title =
    summary.length > SUBJECT_TEXT_MAX ? `${summary.slice(0, SUBJECT_TEXT_MAX).join("")}…` : summary.join("");
  return {
    from: REPORT_SENDER,
    to: SUPPORT_MAILBOX,
    subject: `[${TYPE_LABEL[issue.type]} #${issue.id}] ${title}`,
    text: [
      issue.description,
      "",
      "--",
      `Report #${issue.id}, user #${issue.userId}${issue.area ? `, area: ${issue.area}` : ""}`,
      "The report is also in the admin panel, under reported issues.",
    ].join("\n"),
    ...(screenshot && {
      attachments: [
        {
          filename: `report-${issue.id}.${screenshot.mime.replace("image/", "")}`,
          mime: screenshot.mime,
          bytes: screenshot.bytes,
        },
      ],
    }),
  };
}

/**
 * Mails every saved report to support. Wrapping the repository covers the bot and the web alike.
 *
 * The saved row is the report; the mail only announces it, so a slow or failing provider never
 * delays or fails the learner's submission.
 */
export function withReportMail<R extends ReportedIssueRepository>(repository: R, mail: MailPort | null): R {
  if (!mail) return repository;
  return {
    ...repository,
    async create(...args: Parameters<ReportedIssueRepository["create"]>) {
      const issue = await repository.create(...args);
      void mail
        .send(reportMail(issue, args[3]?.screenshot))
        .catch((err: unknown) => logEvent("report_mail.failed", { issueId: issue.id, ...errorFields(err) }, "warn"));
      return issue;
    },
  };
}
