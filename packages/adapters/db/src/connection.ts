/**
 * Database connection singleton.
 *
 * Extracted from index.ts so that repositories and other internal
 * modules can import getDb/closeDb without going through the barrel
 * (which re-exports them, causing circular dependencies).
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.js";

export type Db = ReturnType<typeof createDb>;

let db: Db | null = null;
let client: postgres.Sql | null = null;
/** The transaction the current call runs in: repositories inside it join it through {@link getDb}. */
const currentTransaction = new AsyncLocalStorage<Db>();

function createDb() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL environment variable is not set");
  }

  client = postgres(databaseUrl);
  return drizzle(client, { schema });
}

/** The singleton Drizzle client, or the open transaction inside {@link inTransaction}. */
export function getDb(): Db {
  const transaction = currentTransaction.getStore();
  if (transaction) return transaction;
  if (!db) {
    db = createDb();
  }
  return db;
}

/** Runs `work` so that every repository call in it commits together or not at all. Await them all: a stray one is lost. */
export function inTransaction<T>(work: () => Promise<T>): Promise<T> {
  // A transaction is a database without `$client`, the raw pool, which only tests reach for and never in here.
  return getDb().transaction((transaction) => currentTransaction.run(transaction as unknown as Db, work));
}

/** Lightweight liveness probe for readiness checks: throws if the DB is unreachable. */
export async function pingDatabase(): Promise<void> {
  await getDb().execute(sql`select 1`);
}

/** Closes the connection pool. Call on graceful shutdown. */
export async function closeDb(): Promise<void> {
  if (client) {
    await client.end();
    client = null;
    db = null;
  }
}
