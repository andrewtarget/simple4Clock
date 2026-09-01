import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import { env } from "../env.js";
import * as schema from "./schema.js";

const dbPath = resolve(process.cwd(), env.databasePath);
mkdirSync(dirname(dbPath), { recursive: true });

const sqlite = new DatabaseSync(dbPath);
sqlite.exec("PRAGMA journal_mode = WAL");
sqlite.exec("PRAGMA foreign_keys = ON");

sqlite.exec(`
CREATE TABLE IF NOT EXISTS members (
  user_id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS voice_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  channel_id TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  ended_at INTEGER,
  leave_reason TEXT
);

CREATE TABLE IF NOT EXISTS stream_segments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  session_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  ended_at INTEGER
);

CREATE TABLE IF NOT EXISTS daily_reports (
  report_date TEXT PRIMARY KEY,
  channel_message_id TEXT,
  payload_json TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS voice_sessions_user_open
  ON voice_sessions (user_id, ended_at);
CREATE INDEX IF NOT EXISTS stream_segments_open
  ON stream_segments (user_id, kind, ended_at);
`);

function rowValues(row: unknown): unknown[] {
  if (row == null) {
    return [];
  }
  if (Array.isArray(row)) {
    return row;
  }
  return Object.values(row as Record<string, unknown>);
}

export const db = drizzle(async (sql, params, method) => {
  const stmt = sqlite.prepare(sql);
  if (method === "run") {
    stmt.run(...params);
    return { rows: [] };
  }
  if (method === "get") {
    const row = stmt.get(...params);
    return { rows: row == null ? [] : [rowValues(row)] };
  }
  const rows = stmt.all(...params);
  return { rows: rows.map(rowValues) };
}, { schema });

export { sqlite };
