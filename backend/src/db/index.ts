import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { PGlite } from "@electric-sql/pglite";
import { env } from "../config/env.js";

const { Pool } = pg;

export type Queryable = {
  query<T extends object = Record<string, unknown>>(
    sql: string,
    params?: unknown[],
  ): Promise<T[]>;
};

export type Database = Queryable & {
  readonly kind: "postgres" | "pglite";
  exec(sql: string): Promise<void>;
  transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T>;
  close(): Promise<void>;
};

let database: Database | null = null;

async function createPostgresDatabase(): Promise<Database> {
  const pool = new Pool({
    connectionString: env.databaseUrl ?? undefined,
    ssl: env.databaseSsl ? { rejectUnauthorized: false } : undefined,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });

  const query: Queryable["query"] = async <T extends object>(
    sql: string,
    params: unknown[] = [],
  ) => {
    const result = await pool.query(sql, params);
    return result.rows as T[];
  };

  return {
    kind: "postgres",
    query,
    async exec(sql: string) {
      await pool.query(sql);
    },
    async transaction<T>(fn: (tx: Queryable) => Promise<T>) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const result = await fn({
          query: async <R extends object>(
            sql: string,
            params: unknown[] = [],
          ) => {
            const response = await client.query(sql, params);
            return response.rows as R[];
          },
        });
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    },
    async close() {
      await pool.end();
    },
  };
}

async function createPgliteDatabase(): Promise<Database> {
  const client = new PGlite(env.pgliteDataDir);
  await client.waitReady;

  const query: Queryable["query"] = async <T extends object>(
    sql: string,
    params: unknown[] = [],
  ) => {
    const result = await client.query<T>(sql, params);
    return result.rows;
  };

  return {
    kind: "pglite",
    query,
    async exec(sql: string) {
      await client.exec(sql);
    },
    async transaction<T>(fn: (tx: Queryable) => Promise<T>) {
      return client.transaction(async (transaction) =>
        fn({
          query: async <R extends object>(
            sql: string,
            params: unknown[] = [],
          ) => {
            const result = await transaction.query<R>(sql, params);
            return result.rows;
          },
        }),
      );
    },
    async close() {
      await client.close();
    },
  };
}

export async function getDb(): Promise<Database> {
  if (!database) {
    database = env.databaseUrl
      ? await createPostgresDatabase()
      : await createPgliteDatabase();
  }
  return database;
}

export async function closeDb(): Promise<void> {
  if (database) {
    await database.close();
    database = null;
  }
}

let schemaSqlCache: string | null = null;

export async function loadSchemaSql(): Promise<string> {
  if (!schemaSqlCache) {
    schemaSqlCache = await readFile(
      fileURLToPath(new URL("./schema.sql", import.meta.url)),
      "utf8",
    );
  }
  return schemaSqlCache;
}

export async function migrate(): Promise<void> {
  const db = await getDb();
  await db.exec(await loadSchemaSql());
}

export async function databaseInfo(): Promise<{
  engine: Database["kind"];
  databaseUrlConfigured: boolean;
}> {
  const db = await getDb();
  return {
    engine: db.kind,
    databaseUrlConfigured: Boolean(env.databaseUrl),
  };
}
