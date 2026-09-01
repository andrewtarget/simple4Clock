import { and, desc, eq, gte, isNull, lte, or } from "drizzle-orm";
import { db } from "./index.js";
import { dailyReports, members, streamSegments, voiceSessions } from "./schema.js";
import { nowMs, overlapMs } from "../time.js";

export type StreamKind = "screen" | "camera";

export async function upsertMember(userId: string, displayName: string): Promise<void> {
  await db
    .insert(members)
    .values({ userId, displayName, updatedAt: nowMs() })
    .onConflictDoUpdate({
      target: members.userId,
      set: { displayName, updatedAt: nowMs() },
    });
}

export async function displayNameOf(userId: string): Promise<string> {
  const row = await db.select().from(members).where(eq(members.userId, userId)).get();
  return row?.displayName ?? userId;
}

export async function openSession(userId: string) {
  return db
    .select()
    .from(voiceSessions)
    .where(and(eq(voiceSessions.userId, userId), isNull(voiceSessions.endedAt)))
    .get();
}

export async function startSession(userId: string, channelId: string, at = nowMs()): Promise<number> {
  const result = await db
    .insert(voiceSessions)
    .values({ userId, channelId, startedAt: at, endedAt: null, leaveReason: null })
    .returning({ id: voiceSessions.id })
    .get();
  if (!result) {
    throw new Error("failed to start voice session");
  }
  return result.id;
}

export async function endSession(sessionId: number, reason: string, at = nowMs()): Promise<void> {
  await db
    .update(voiceSessions)
    .set({ endedAt: at, leaveReason: reason })
    .where(eq(voiceSessions.id, sessionId));
  await db
    .update(streamSegments)
    .set({ endedAt: at })
    .where(and(eq(streamSegments.sessionId, sessionId), isNull(streamSegments.endedAt)));
}

export async function openSegment(userId: string, sessionId: number, kind: StreamKind) {
  return db
    .select()
    .from(streamSegments)
    .where(
      and(
        eq(streamSegments.userId, userId),
        eq(streamSegments.sessionId, sessionId),
        eq(streamSegments.kind, kind),
        isNull(streamSegments.endedAt),
      ),
    )
    .get();
}

export async function startSegment(
  userId: string,
  sessionId: number,
  kind: StreamKind,
  at = nowMs(),
): Promise<void> {
  if (await openSegment(userId, sessionId, kind)) {
    return;
  }
  await db.insert(streamSegments).values({ userId, sessionId, kind, startedAt: at, endedAt: null });
}

export async function endSegment(
  userId: string,
  sessionId: number,
  kind: StreamKind,
  at = nowMs(),
): Promise<void> {
  const open = await openSegment(userId, sessionId, kind);
  if (!open) {
    return;
  }
  await db.update(streamSegments).set({ endedAt: at }).where(eq(streamSegments.id, open.id));
}

export async function closeAllOpenSessions(reason: string, at = nowMs()): Promise<number> {
  const open = await db.select().from(voiceSessions).where(isNull(voiceSessions.endedAt)).all();
  for (const session of open) {
    await endSession(session.id, reason, at);
  }
  return open.length;
}

export type Totals = {
  userId: string;
  displayName: string;
  voiceMs: number;
  screenMs: number;
  cameraMs: number;
};

function overlappingRows<T extends { startedAt: number; endedAt: number | null }>(
  rows: T[],
  rangeStart: number,
  rangeEnd: number,
): T[] {
  return rows.filter((row) => {
    const end = row.endedAt ?? nowMs();
    return row.startedAt < rangeEnd && end > rangeStart;
  });
}

export async function totalsInRange(rangeStart: number, rangeEnd: number): Promise<Totals[]> {
  const sessionRows = await db
    .select()
    .from(voiceSessions)
    .where(
      and(lte(voiceSessions.startedAt, rangeEnd), or(isNull(voiceSessions.endedAt), gte(voiceSessions.endedAt, rangeStart))),
    )
    .all();
  const segmentRows = await db
    .select()
    .from(streamSegments)
    .where(
      and(lte(streamSegments.startedAt, rangeEnd), or(isNull(streamSegments.endedAt), gte(streamSegments.endedAt, rangeStart))),
    )
    .all();

  const sessions = overlappingRows(sessionRows, rangeStart, rangeEnd);
  const segments = overlappingRows(segmentRows, rangeStart, rangeEnd);

  const map = new Map<string, Totals>();
  const ensure = async (userId: string): Promise<Totals> => {
    let row = map.get(userId);
    if (!row) {
      row = { userId, displayName: await displayNameOf(userId), voiceMs: 0, screenMs: 0, cameraMs: 0 };
      map.set(userId, row);
    }
    return row;
  };

  for (const session of sessions) {
    (await ensure(session.userId)).voiceMs += overlapMs(session.startedAt, session.endedAt, rangeStart, rangeEnd);
  }
  for (const segment of segments) {
    const row = await ensure(segment.userId);
    const ms = overlapMs(segment.startedAt, segment.endedAt, rangeStart, rangeEnd);
    if (segment.kind === "camera") {
      row.cameraMs += ms;
    } else {
      row.screenMs += ms;
    }
  }

  return [...map.values()].sort((a, b) => b.voiceMs - a.voiceMs);
}

export async function totalsForUser(userId: string, rangeStart: number, rangeEnd: number): Promise<Totals> {
  const all = await totalsInRange(rangeStart, rangeEnd);
  return (
    all.find((row) => row.userId === userId) ?? {
      userId,
      displayName: await displayNameOf(userId),
      voiceMs: 0,
      screenMs: 0,
      cameraMs: 0,
    }
  );
}

export async function currentlyOnDuty(): Promise<
  {
    userId: string;
    displayName: string;
    sharing: boolean;
    camera: boolean;
    startedAt: number;
  }[]
> {
  const sessions = await db
    .select()
    .from(voiceSessions)
    .where(isNull(voiceSessions.endedAt))
    .orderBy(desc(voiceSessions.startedAt))
    .all();
  const result = [];
  for (const session of sessions) {
    result.push({
      userId: session.userId,
      displayName: await displayNameOf(session.userId),
      sharing: Boolean(await openSegment(session.userId, session.id, "screen")),
      camera: Boolean(await openSegment(session.userId, session.id, "camera")),
      startedAt: session.startedAt,
    });
  }
  return result;
}

export async function saveDailyReport(
  reportDate: string,
  channelMessageId: string | null,
  payload: unknown,
): Promise<void> {
  const payloadJson = JSON.stringify(payload);
  await db
    .insert(dailyReports)
    .values({
      reportDate,
      channelMessageId,
      payloadJson,
      createdAt: nowMs(),
    })
    .onConflictDoUpdate({
      target: dailyReports.reportDate,
      set: { channelMessageId, payloadJson, createdAt: nowMs() },
    });
}

export async function getDailyReport(reportDate: string) {
  return db.select().from(dailyReports).where(eq(dailyReports.reportDate, reportDate)).get();
}
