import { ChannelType, type Client, type TextChannel } from "discord.js";
import { env } from "../env.js";
import { getDailyReport, saveDailyReport, totalsInRange } from "../db/queries.js";
import { buildReportEmbed, buildReportPayload } from "../report.js";
import { dayRange, localHourMinute, todayKey } from "../time.js";

export async function sendDailyReport(channel: TextChannel, dayKey: string): Promise<void> {
  const { start, end } = dayRange(env.timezone, dayKey);
  const rows = await totalsInRange(start, end);
  const payload = buildReportPayload(dayKey, rows);
  const embed = buildReportEmbed(`${dayKey} 考勤日报`, rows);
  const existing = await getDailyReport(dayKey);

  if (existing?.channelMessageId) {
    try {
      const message = await channel.messages.fetch(existing.channelMessageId);
      await message.edit({ embeds: [embed] });
      await saveDailyReport(dayKey, message.id, payload);
      return;
    } catch {
      // message deleted; send a new one
    }
  }

  const sent = await channel.send({ embeds: [embed] });
  await saveDailyReport(dayKey, sent.id, payload);
}

export function startDailyReportScheduler(client: Client): void {
  setInterval(() => {
    void tick(client);
  }, 30_000);
}

async function tick(client: Client): Promise<void> {
  const { hour, minute, dayKey } = localHourMinute(env.timezone);
  if (hour !== env.reportHour || minute !== 0) {
    return;
  }
  if (await getDailyReport(dayKey)) {
    return;
  }
  const channel = await client.channels.fetch(env.reportChannelId);
  if (!channel || channel.type !== ChannelType.GuildText) {
    console.error("daily report channel missing");
    return;
  }
  await sendDailyReport(channel, todayKey(env.timezone));
}
