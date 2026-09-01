import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const members = sqliteTable("members", {
  userId: text("user_id").primaryKey(),
  displayName: text("display_name").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const voiceSessions = sqliteTable("voice_sessions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: text("user_id").notNull(),
  channelId: text("channel_id").notNull(),
  startedAt: integer("started_at").notNull(),
  endedAt: integer("ended_at"),
  leaveReason: text("leave_reason"),
});

export const streamSegments = sqliteTable("stream_segments", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: text("user_id").notNull(),
  sessionId: integer("session_id").notNull(),
  kind: text("kind").notNull(),
  startedAt: integer("started_at").notNull(),
  endedAt: integer("ended_at"),
});

export const dailyReports = sqliteTable("daily_reports", {
  reportDate: text("report_date").primaryKey(),
  channelMessageId: text("channel_message_id"),
  payloadJson: text("payload_json").notNull(),
  createdAt: integer("created_at").notNull(),
});

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});
