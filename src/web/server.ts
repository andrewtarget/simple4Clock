import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { env } from "../env.js";
import { currentlyOnDuty, totalsInRange } from "../db/queries.js";
import { coverageLabel, dayRange, formatDuration, todayKey, weekRange } from "../time.js";
import type { Totals } from "../db/queries.js";

function authorized(token: string | undefined): boolean {
  return Boolean(token) && token === env.statsToken;
}

function table(rows: Totals[]): string {
  if (rows.length === 0) {
    return `<p class="empty">这段时间还没有记录。</p>`;
  }
  const body = rows
    .map(
      (row) => `<tr>
        <td>${escapeHtml(row.displayName)}</td>
        <td>${formatDuration(row.voiceMs)}</td>
        <td>${formatDuration(row.screenMs)}</td>
        <td>${coverageLabel(row.voiceMs, row.screenMs)}</td>
      </tr>`,
    )
    .join("");
  return `<table>
    <thead><tr><th>成员</th><th>在岗</th><th>共享屏幕</th><th>覆盖率</th></tr></thead>
    <tbody>${body}</tbody>
  </table>`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function page(): Promise<string> {
  const dayKey = todayKey(env.timezone);
  const today = dayRange(env.timezone, dayKey);
  const week = weekRange(env.timezone);
  const live = await currentlyOnDuty();
  const todayRows = await totalsInRange(today.start, today.end);
  const weekRows = await totalsInRange(week.start, week.end);
  const liveHtml =
    live.length === 0
      ? `<p class="empty">现在没人在考勤语音房。</p>`
      : `<ul>${live
          .map(
            (row) =>
              `<li><strong>${escapeHtml(row.displayName)}</strong> · 共享 ${row.sharing ? "开" : "关"} · 摄像头 ${row.camera ? "开" : "关"}</li>`,
          )
          .join("")}</ul>`;

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>simple4Clock 统计</title>
  <style>
    :root { color-scheme: dark; }
    body { font-family: ui-sans-serif, system-ui, sans-serif; margin: 0; background: #111318; color: #e8eaed; }
    main { max-width: 860px; margin: 0 auto; padding: 32px 20px 64px; }
    h1 { font-size: 28px; margin: 0 0 8px; }
    h2 { font-size: 18px; margin: 32px 0 12px; }
    p, li { color: #c4c7cc; }
    .sub { color: #9aa0a6; margin-bottom: 28px; }
    table { width: 100%; border-collapse: collapse; background: #1b1e25; border-radius: 12px; overflow: hidden; }
    th, td { text-align: left; padding: 10px 12px; border-bottom: 1px solid #2a2e36; }
    th { color: #9aa0a6; font-weight: 600; font-size: 13px; }
    .empty { background: #1b1e25; padding: 16px; border-radius: 12px; }
    ul { background: #1b1e25; padding: 12px 16px; border-radius: 12px; }
  </style>
</head>
<body>
  <main>
    <h1>simple4Clock</h1>
    <p class="sub">时区 ${env.timezone} · 今天 ${dayKey} · 本周 ${week.label}</p>
    <h2>当前在岗</h2>
    ${liveHtml}
    <h2>今天</h2>
    ${table(todayRows)}
    <h2>本周</h2>
    ${table(weekRows)}
  </main>
</body>
</html>`;
}

export function startStatsServer(): void {
  const app = new Hono();

  app.get("/", async (c) => {
    const token = c.req.query("token") ?? c.req.header("x-stats-token") ?? "";
    if (!authorized(token)) {
      return c.text("unauthorized", 401);
    }
    return c.html(await page());
  });

  serve({ fetch: app.fetch, hostname: env.statsBind, port: env.statsPort }, (info) => {
    console.log(`stats page http://${info.address}:${info.port}/?token=***`);
  });
}
