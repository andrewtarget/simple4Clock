import { EmbedBuilder } from "discord.js";
import { coverageLabel, formatDuration } from "./time.js";
import type { Totals } from "./db/queries.js";

export function buildReportPayload(dayKey: string, rows: Totals[]) {
  const teamVoice = rows.reduce((sum, row) => sum + row.voiceMs, 0);
  const teamScreen = rows.reduce((sum, row) => sum + row.screenMs, 0);
  return {
    dayKey,
    generatedAt: Date.now(),
    teamVoiceMs: teamVoice,
    teamScreenMs: teamScreen,
    members: rows.map((row) => ({
      userId: row.userId,
      displayName: row.displayName,
      voiceMs: row.voiceMs,
      screenMs: row.screenMs,
      cameraMs: row.cameraMs,
      coverage: coverageLabel(row.voiceMs, row.screenMs),
    })),
  };
}

export function buildReportEmbed(title: string, rows: Totals[]): EmbedBuilder {
  const teamVoice = rows.reduce((sum, row) => sum + row.voiceMs, 0);
  const teamScreen = rows.reduce((sum, row) => sum + row.screenMs, 0);
  const lines =
    rows.length === 0
      ? "今天还没有人进入考勤语音房。"
      : rows
          .map((row, index) => {
            const share = formatDuration(row.screenMs);
            const voice = formatDuration(row.voiceMs);
            const cover = coverageLabel(row.voiceMs, row.screenMs);
            return `${index + 1}. **${row.displayName}**　在岗 ${voice}　共享 ${share}　覆盖 ${cover}`;
          })
          .join("\n");

  return new EmbedBuilder()
    .setTitle(title)
    .setDescription(lines)
    .addFields(
      { name: "团队在岗", value: formatDuration(teamVoice), inline: true },
      { name: "团队共享", value: formatDuration(teamScreen), inline: true },
      { name: "团队覆盖", value: coverageLabel(teamVoice, teamScreen), inline: true },
    )
    .setColor(0x5865f2)
    .setFooter({ text: "只统计数据，共享屏幕 = Discord Go Live" })
    .setTimestamp(new Date());
}
