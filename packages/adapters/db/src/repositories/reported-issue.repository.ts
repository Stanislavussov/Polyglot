import type { IssueArea, IssueReportExtras, ScreenshotMime } from "@polyglot/core";
import type { SQL } from "drizzle-orm";
import { and, countDistinct, desc, eq, gt, ilike, or, sql } from "drizzle-orm";
import { getDb } from "../connection.js";
import { escapeLikePattern } from "../like-escape.js";
import type { IssueStatus, IssueType, ReportedIssue } from "../schema.js";
import { reportedIssueScreenshots, reportedIssues, users } from "../schema.js";

export interface ReportedIssueListFilters {
  page: number;
  limit: number;
  status?: IssueStatus;
  search?: string;
}

export interface ReportedIssueListItem {
  id: number;
  userId: number;
  type: IssueType;
  area: IssueArea | null;
  description: string;
  status: IssueStatus;
  createdAt: Date;
  updatedAt: Date;
  hasScreenshot: boolean;
  user: {
    id: number;
    telegramId: number | null;
    username: string | null;
  };
}

export interface ReportedIssueListResult {
  issues: ReportedIssueListItem[];
  total: number;
  page: number;
  limit: number;
}

function buildListWhere(filters: ReportedIssueListFilters): SQL | undefined {
  const conditions: SQL[] = [];

  if (filters.status) {
    conditions.push(eq(reportedIssues.status, filters.status));
  }

  const search = filters.search?.trim();
  if (search) {
    const pattern = `%${escapeLikePattern(search)}%`;
    const searchCondition = or(
      ilike(reportedIssues.description, pattern),
      ilike(users.username, pattern),
      sql`${users.telegramId}::text ilike ${pattern}`,
    );

    if (searchCondition) {
      conditions.push(searchCondition);
    }
  }

  return conditions.length > 0 ? and(...conditions) : undefined;
}

export const reportedIssueRepository = {
  async create(
    userId: number,
    type: IssueType,
    description: string,
    extras: IssueReportExtras = {},
  ): Promise<ReportedIssue> {
    const db = getDb();
    const values = {
      userId,
      type,
      description,
      ...(extras.area ? { area: extras.area } : {}),
      ...(extras.contentRef ? { contentRef: extras.contentRef } : {}),
    };
    const screenshot = extras.screenshot;
    if (!screenshot) {
      const rows = await db.insert(reportedIssues).values(values).returning();
      return rows[0]!;
    }
    // One transaction: a report never lands without the picture its text refers to.
    return db.transaction(async (tx) => {
      const issue = (await tx.insert(reportedIssues).values(values).returning())[0]!;
      await tx
        .insert(reportedIssueScreenshots)
        .values({ issueId: issue.id, mime: screenshot.mime, data: screenshot.bytes });
      return issue;
    });
  },

  async countComplainers(contentRef: string, since: Date | null): Promise<number> {
    const [row] = await getDb()
      .select({ people: countDistinct(reportedIssues.userId) })
      .from(reportedIssues)
      .where(and(eq(reportedIssues.contentRef, contentRef), since ? gt(reportedIssues.createdAt, since) : undefined));
    return row?.people ?? 0;
  },

  async getScreenshot(issueId: number): Promise<{ mime: ScreenshotMime; data: Uint8Array } | null> {
    const db = getDb();
    const rows = await db
      .select({ mime: reportedIssueScreenshots.mime, data: reportedIssueScreenshots.data })
      .from(reportedIssueScreenshots)
      .where(eq(reportedIssueScreenshots.issueId, issueId));
    return rows[0] ?? null;
  },

  async findByUser(userId: number): Promise<ReportedIssue[]> {
    const db = getDb();
    return db
      .select()
      .from(reportedIssues)
      .where(eq(reportedIssues.userId, userId))
      .orderBy(desc(reportedIssues.createdAt));
  },

  async findByStatus(status: IssueStatus): Promise<ReportedIssue[]> {
    const db = getDb();
    return db
      .select()
      .from(reportedIssues)
      .where(eq(reportedIssues.status, status))
      .orderBy(desc(reportedIssues.createdAt));
  },

  async list(filters: ReportedIssueListFilters): Promise<ReportedIssueListResult> {
    const db = getDb();
    const offset = (filters.page - 1) * filters.limit;
    const where = buildListWhere(filters);

    const query = db
      .select({
        id: reportedIssues.id,
        userId: reportedIssues.userId,
        type: reportedIssues.type,
        area: reportedIssues.area,
        description: reportedIssues.description,
        status: reportedIssues.status,
        createdAt: reportedIssues.createdAt,
        updatedAt: reportedIssues.updatedAt,
        hasScreenshot: sql<boolean>`exists (select 1 from ${reportedIssueScreenshots} where ${reportedIssueScreenshots.issueId} = ${reportedIssues.id})`,
        user: {
          id: users.id,
          telegramId: users.telegramId,
          username: users.username,
        },
      })
      .from(reportedIssues)
      .innerJoin(users, eq(reportedIssues.userId, users.id))
      .$dynamic()
      .orderBy(desc(reportedIssues.createdAt))
      .limit(filters.limit)
      .offset(offset);

    const countQuery = db
      .select({ count: sql<number>`count(*)` })
      .from(reportedIssues)
      .innerJoin(users, eq(reportedIssues.userId, users.id))
      .$dynamic();

    const [issues, countRows] = await Promise.all([
      where ? query.where(where) : query,
      where ? countQuery.where(where) : countQuery,
    ]);

    return {
      issues,
      total: countRows[0]?.count ?? 0,
      page: filters.page,
      limit: filters.limit,
    };
  },

  async updateStatus(issueId: number, status: IssueStatus): Promise<ReportedIssue | null> {
    const db = getDb();
    const rows = await db
      .update(reportedIssues)
      .set({ status, updatedAt: new Date() })
      .where(eq(reportedIssues.id, issueId))
      .returning();
    return rows[0] ?? null;
  },
};
