import mysql from "mysql2/promise";
import { randomUUID } from "node:crypto";

// One pool per server process. Passenger may run several processes; each gets its own small pool.
let pool: mysql.Pool | undefined;

export function db(): mysql.Pool {
  if (!pool) {
    const { DATABASE_HOST, DATABASE_PORT, DATABASE_USER, DATABASE_PASSWORD, DATABASE_NAME } = process.env;
    if (!DATABASE_USER || !DATABASE_NAME) {
      throw new Error("Database is not configured (DATABASE_USER / DATABASE_NAME missing).");
    }
    pool = mysql.createPool({
      host: DATABASE_HOST || "localhost",
      port: Number(DATABASE_PORT || 3306),
      user: DATABASE_USER,
      password: DATABASE_PASSWORD,
      database: DATABASE_NAME,
      connectionLimit: 5,
      charset: "utf8mb4",
      timezone: "Z",
      dateStrings: false,
      supportBigNumbers: true,
      bigNumberStrings: false,
    });
  }
  return pool;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- DB rows are dynamic and must be JSON-serialisable for server functions
export type Row = Record<string, any>;

export async function query<T = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
  const [rows] = await db().query(sql, params);
  return rows as T[];
}

export async function one<T = Row>(sql: string, params: unknown[] = []): Promise<T | null> {
  const rows = await query<T>(sql, params);
  return rows[0] ?? null;
}

export async function exec(sql: string, params: unknown[] = []) {
  const [res] = await db().execute(sql, params as never);
  return res as mysql.ResultSetHeader;
}

export const uuid = () => randomUUID();

/** Convert JS values for MySQL: Dates -> 'YYYY-MM-DD HH:MM:SS' (UTC), booleans -> 0/1, arrays/objects -> JSON. */
export function toDb(v: unknown): unknown {
  if (v === undefined) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 19).replace("T", " ");
  if (typeof v === "boolean") return v ? 1 : 0;
  if (Array.isArray(v) || (v && typeof v === "object")) return JSON.stringify(v);
  return v;
}

/** Normalise DB rows for JSON transport: Date -> ISO string, TINYINT flags -> boolean. */
export function fromDb<T extends Row>(row: T, boolCols: string[] = [], jsonCols: string[] = []): T {
  const out: Row = { ...row };
  for (const [k, v] of Object.entries(out)) {
    if (v instanceof Date) out[k] = v.toISOString();
  }
  for (const c of boolCols) if (c in out) out[c] = Boolean(out[c]);
  for (const c of jsonCols) {
    if (c in out && typeof out[c] === "string") {
      try {
        out[c] = JSON.parse(out[c] as string);
      } catch {
        out[c] = c === "tags" ? [] : null;
      }
    } else if (c in out && out[c] == null && c === "tags") {
      out[c] = [];
    }
  }
  return out as T;
}

/** Accepts ISO strings / datetime-local values and returns a MySQL DATETIME string in UTC. */
export function toDateTime(v: unknown): string | null {
  if (v == null || v === "") return null;
  const d = new Date(String(v));
  if (Number.isNaN(d.getTime())) throw new Error(`Invalid date: ${String(v)}`);
  return d.toISOString().slice(0, 19).replace("T", " ");
}
