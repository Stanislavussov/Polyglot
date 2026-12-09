/**
 * Port interface for the Reported Issue Repository.
 *
 * The bot and the web only ever create a report; the list/status-update surface
 * used by the admin panel stays adapter-only.
 */
import type { IssueArea } from "../modules/issue-reports/issue-areas.js";
import type { ScreenshotMime } from "../modules/issue-reports/screenshot.js";

export type IssueType = "bug" | "suggestion" | "other";

export interface ReportedIssue {
  id: number;
  userId: number;
  type: IssueType;
  area: IssueArea | null;
  description: string;
  status: "open" | "in_progress" | "resolved" | "rejected";
  createdAt: Date;
  updatedAt: Date;
}

/** A picture already checked by `checkScreenshot`: its type comes from its bytes. */
export interface IssueScreenshot {
  mime: ScreenshotMime;
  bytes: Uint8Array;
}

/** What only the web form collects; the bot's chat dialog asks for neither. */
export interface IssueReportExtras {
  area?: IssueArea;
  screenshot?: IssueScreenshot;
}

export interface ReportedIssueRepository {
  create(userId: number, type: IssueType, description: string, extras?: IssueReportExtras): Promise<ReportedIssue>;
}
