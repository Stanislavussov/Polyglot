import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ── Capture the cutoff handed to every `lt(column, cutoff)` predicate ──────────
// Retention issues `delete(table).where(lt(table.ts, cutoff))` per telemetry
// table. Spying on `lt` lets us assert the pruning boundary directly (old rows
// fall below the cutoff, fresh rows do not) without a live database.

interface LtCall {
  column: unknown;
  cutoff: unknown;
}
let ltCalls: LtCall[] = [];

vi.mock("drizzle-orm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("drizzle-orm")>();
  return {
    ...actual,
    lt: (column: unknown, cutoff: unknown) => {
      ltCalls.push({ column, cutoff });
      return { __ltCutoff: cutoff };
    },
  };
});

// ── Mock DB: each delete().where().returning() yields a distinct row set ───────

let deleteInvocations = 0;
/** Rows "deleted" per delete call, in the fixed order retention issues them. */
let rowsPerDelete: unknown[][] = [];
/** Table objects handed to `delete()`, so tests can assert which tables are pruned at all. */
let deletedTables: unknown[] = [];

const mockDb = {
  delete: vi.fn((table: unknown) => {
    const idx = deleteInvocations++;
    deletedTables.push(table);
    return {
      where: vi.fn(() => ({
        returning: vi.fn(() => Promise.resolve(rowsPerDelete[idx] ?? [])),
      })),
    };
  }),
};

vi.mock("../connection.js", () => ({
  getDb: () => mockDb,
}));

const { runTelemetryRetention, DEFAULT_RETENTION_DAYS, PRODUCT_EVENT_RETENTION_DAYS } = await import("../retention.js");
const { momentumEvents, productEvents, userMomentum, wordReviewLog } = await import("../schema.js");

const MS_PER_DAY = 24 * 60 * 60 * 1000;

beforeEach(() => {
  ltCalls = [];
  deleteInvocations = 0;
  rowsPerDelete = [];
  deletedTables = [];
  vi.clearAllMocks();
  mockDb.delete.mockImplementation((table: unknown) => {
    const idx = deleteInvocations++;
    deletedTables.push(table);
    return {
      where: vi.fn(() => ({
        returning: vi.fn(() => Promise.resolve(rowsPerDelete[idx] ?? [])),
      })),
    };
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("runTelemetryRetention", () => {
  it("prunes every telemetry table below a now-minus-horizon cutoff", async () => {
    const before = Date.now();
    await runTelemetryRetention(DEFAULT_RETENTION_DAYS);
    const after = Date.now();

    // One delete + one lt predicate per telemetry table (14 tables, product events in two parts).
    expect(mockDb.delete).toHaveBeenCalledTimes(14);
    expect(ltCalls).toHaveLength(15);

    // Every timestamp cutoff is exactly `now - 90d`; the compact daily counter
    // uses the same instant rendered as a UTC "YYYY-MM-DD" day string.
    const expectedLo = before - DEFAULT_RETENTION_DAYS * MS_PER_DAY;
    const expectedHi = after - DEFAULT_RETENTION_DAYS * MS_PER_DAY;
    const expectedDay = new Date(expectedLo).toISOString().slice(0, 10);

    // Product events run on their own, shorter horizon, except feature uses: they are read next to AI calls.
    const productCutoffs = ltCalls.filter(({ column }) => column === productEvents.createdAt);
    expect(productCutoffs.map(({ cutoff }) => Math.round((before - (cutoff as Date).getTime()) / MS_PER_DAY))).toEqual([
      PRODUCT_EVENT_RETENTION_DAYS,
      DEFAULT_RETENTION_DAYS,
    ]);

    for (const { column, cutoff } of ltCalls) {
      if (column === productEvents.createdAt) continue;
      if (cutoff instanceof Date) {
        expect(cutoff.getTime()).toBeGreaterThanOrEqual(expectedLo - 1000);
        expect(cutoff.getTime()).toBeLessThanOrEqual(expectedHi + 1000);
      } else {
        // The user_daily_request_counts `day` column is a date string.
        expect(cutoff).toBe(expectedDay);
      }
    }
  });

  it("keeps rows at the horizon boundary and prunes older ones", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2025-06-15T12:00:00.000Z"));

    await runTelemetryRetention(90);

    const cutoff = ltCalls.find((c) => c.cutoff instanceof Date)?.cutoff as Date;
    expect(cutoff).toBeInstanceOf(Date);

    const fresh = new Date("2025-06-15T11:00:00.000Z"); // 1h old — kept
    const stale = new Date("2025-03-01T12:00:00.000Z"); // >90d old — pruned
    // The DELETE removes rows strictly older than the cutoff.
    expect(fresh.getTime() < cutoff.getTime()).toBe(false);
    expect(stale.getTime() < cutoff.getTime()).toBe(true);
  });

  it("prunes product_events on its own shorter horizon, and follows a shorter caller horizon down", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2025-06-15T12:00:00.000Z"));

    await runTelemetryRetention(DEFAULT_RETENTION_DAYS);

    const productCutoff = ltCalls.find((call) => call.column === productEvents.createdAt)?.cutoff as Date;
    expect(productCutoff.getTime()).toBe(Date.now() - PRODUCT_EVENT_RETENTION_DAYS * MS_PER_DAY);

    // A 45-day-old funnel row is past the product horizon but well inside the
    // shared 90-day one: without its own cutoff it would still be here.
    const fortyFiveDaysOld = new Date(Date.now() - 45 * MS_PER_DAY);
    expect(fortyFiveDaysOld.getTime() < productCutoff.getTime()).toBe(true);

    // A caller asking for less than 30 days still wins — the constant is a
    // ceiling on how long these rows live, not a floor.
    ltCalls = [];
    await runTelemetryRetention(7);
    const shortCutoff = ltCalls.find((call) => call.column === productEvents.createdAt)?.cutoff as Date;
    expect(shortCutoff.getTime()).toBe(Date.now() - 7 * MS_PER_DAY);
  });

  // @business A learner's answers and mistakes are theirs: they are never swept away.
  it("never prunes the learner's answers", async () => {
    await runTelemetryRetention(1);
    expect(deletedTables).not.toContain(wordReviewLog);
  });

  it("honours a custom shorter horizon", async () => {
    const before = Date.now();
    await runTelemetryRetention(7);
    const cutoff = ltCalls.find((c) => c.cutoff instanceof Date)?.cutoff as Date;
    expect(Math.abs(cutoff.getTime() - (before - 7 * MS_PER_DAY))).toBeLessThan(2000);
  });

  it("reports the number of rows deleted per table", async () => {
    // Fixed issue order in retention.ts:
    // [0] dictionary_lookup_logs [1] translation_requests [2] translation_request_timings
    // [3] ai_request_latencies [4] language_detection_events [5] notification_history
    // [6] momentum_events [7] bot_sessions [8] user_daily_request_counts [9] mentor_messages
    // [10] product_events [11] notification_deliveries [12] quick_translations [13] quick_details
    rowsPerDelete = [
      [{ id: 1 }, { id: 2 }], // dictionary_lookup_logs → 2
      [{ id: 3 }], // translation_requests → 1
      [], // translation_request_timings → 0
      [{ id: 4 }, { id: 5 }, { id: 6 }], // ai_request_latencies → 3
      [], // language_detection_events → 0
      [{ id: 7 }], // notification_history → 1
      [{ id: 8 }, { id: 9 }], // momentum_events → 2
      [{ key: "a" }], // bot_sessions → 1
      [{ userId: 1 }, { userId: 2 }], // user_daily_request_counts → 2
      [{ id: 8 }], // mentor_messages → 1
      [{ id: 10 }, { id: 11 }, { id: 12 }], // product_events → 3
      [{ id: 13 }, { id: 14 }], // notification_deliveries → 2
      [{ id: 15 }], // quick_translations → 1
      [{ id: 16 }, { id: 17 }], // quick_details → 2
    ];

    const result = await runTelemetryRetention();

    expect(result).toEqual({
      dictionary_lookup_logs: 2,
      translation_requests: 1,
      translation_request_timings: 0,
      ai_request_latencies: 3,
      language_detection_events: 0,
      notification_history: 1,
      momentum_events: 2,
      bot_sessions: 1,
      user_daily_request_counts: 2,
      mentor_messages: 1,
      product_events: 3,
      notification_deliveries: 2,
      quick_translations: 1,
      quick_details: 2,
    });
  });

  it("prunes momentum_events past the horizon and never touches the user_momentum snapshot", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2025-06-15T12:00:00.000Z"));

    await runTelemetryRetention(90);

    expect(deletedTables).toContain(momentumEvents);
    // The snapshot is the durable score: retention must leave even a long-stale row alone.
    expect(deletedTables).not.toContain(userMomentum);

    const momentumCutoff = ltCalls.find((c) => c.column === momentumEvents.occurredAt)?.cutoff as Date;
    expect(momentumCutoff).toBeInstanceOf(Date);

    const recentEvent = new Date("2025-06-01T12:00:00.000Z"); // 14d old — kept
    const staleEvent = new Date("2025-01-10T12:00:00.000Z"); // >90d old — pruned
    expect(recentEvent.getTime() < momentumCutoff.getTime()).toBe(false);
    expect(staleEvent.getTime() < momentumCutoff.getTime()).toBe(true);
  });
});
