import { DateTime } from "luxon";

export function nowMs(): number {
  return Date.now();
}

export function todayKey(timezone: string, atMs = nowMs()): string {
  return DateTime.fromMillis(atMs, { zone: timezone }).toFormat("yyyy-MM-dd");
}

export function dayRange(timezone: string, dayKey: string): { start: number; end: number } {
  const start = DateTime.fromISO(dayKey, { zone: timezone }).startOf("day");
  const end = start.plus({ days: 1 });
  return { start: start.toMillis(), end: end.toMillis() };
}

export function weekRange(timezone: string, atMs = nowMs()): { start: number; end: number; label: string } {
  const now = DateTime.fromMillis(atMs, { zone: timezone });
  const start = now.startOf("week"); // Monday in luxon ISO week
  const end = start.plus({ weeks: 1 });
  return {
    start: start.toMillis(),
    end: end.toMillis(),
    label: `${start.toFormat("yyyy-MM-dd")} ~ ${end.minus({ days: 1 }).toFormat("yyyy-MM-dd")}`,
  };
}

export function overlapMs(
  start: number,
  end: number | null,
  rangeStart: number,
  rangeEnd: number,
  now = nowMs(),
): number {
  const closed = end ?? now;
  const a = Math.max(start, rangeStart);
  const b = Math.min(closed, rangeEnd);
  return Math.max(0, b - a);
}

export function formatDuration(ms: number): string {
  const totalMinutes = Math.round(ms / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0) {
    return `${minutes} 分钟`;
  }
  return `${hours} 小时 ${minutes} 分钟`;
}

export function coverageLabel(voiceMs: number, streamMs: number): string {
  if (voiceMs <= 0) {
    return "—";
  }
  const pct = Math.round((streamMs / voiceMs) * 100);
  return `${Math.min(pct, 999)}%`;
}

export function localHourMinute(timezone: string, atMs = nowMs()): { hour: number; minute: number; dayKey: string } {
  const dt = DateTime.fromMillis(atMs, { zone: timezone });
  return { hour: dt.hour, minute: dt.minute, dayKey: dt.toFormat("yyyy-MM-dd") };
}
