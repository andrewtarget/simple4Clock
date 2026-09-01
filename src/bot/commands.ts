import {
  ChannelType,
  REST,
  Routes,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
  type Client,
} from "discord.js";
import { env } from "../env.js";
import { currentlyOnDuty, openSession, totalsForUser, totalsInRange } from "../db/queries.js";
import { coverageLabel, dayRange, formatDuration, todayKey, weekRange } from "../time.js";
import { sendDailyReport } from "../jobs/dailyReport.js";

const commands = [
  new SlashCommandBuilder().setName("status").setDescription("查看我现在的在岗和共享屏幕状态"),
  new SlashCommandBuilder()
    .setName("stats")
    .setDescription("查看今天或本周的考勤统计")
    .addStringOption((option) =>
      option
        .setName("range")
        .setDescription("时间范围")
        .addChoices({ name: "今天", value: "today" }, { name: "本周", value: "week" }),
    ),
  new SlashCommandBuilder()
    .setName("report")
    .setDescription("发送今日考勤日报到日报频道")
    .addSubcommand((sub) => sub.setName("today").setDescription("立即发送今天的总结日报")),
].map((command) => command.toJSON());

export async function registerCommands(): Promise<void> {
  const rest = new REST({ version: "10" }).setToken(env.discordToken);
  await rest.put(Routes.applicationGuildCommands(env.discordClientId, env.discordGuildId), { body: commands });
}

export async function handleChatCommand(interaction: ChatInputCommandInteraction, client: Client): Promise<void> {
  if (interaction.commandName === "status") {
    await interaction.deferReply({ ephemeral: true });
    const session = await openSession(interaction.user.id);
    const onDuty = (await currentlyOnDuty()).find((row) => row.userId === interaction.user.id);
    const { start, end } = dayRange(env.timezone, todayKey(env.timezone));
    const today = await totalsForUser(interaction.user.id, start, end);
    const lines = [
      onDuty ? "当前：**在岗**" : "当前：**不在考勤语音房**",
      onDuty ? `共享屏幕：${onDuty.sharing ? "开" : "关"}` : "",
      onDuty ? `摄像头：${onDuty.camera ? "开" : "关"}` : "",
      session ? `本段开始于 <t:${Math.floor(session.startedAt / 1000)}:t>` : "",
      `今天在岗 ${formatDuration(today.voiceMs)}　共享 ${formatDuration(today.screenMs)}　覆盖 ${coverageLabel(today.voiceMs, today.screenMs)}`,
    ].filter(Boolean);
    await interaction.editReply(lines.join("\n"));
    return;
  }

  if (interaction.commandName === "stats") {
    await interaction.deferReply({ ephemeral: true });
    const range = interaction.options.getString("range") ?? "today";
    if (range === "week") {
      const week = weekRange(env.timezone);
      const row = await totalsForUser(interaction.user.id, week.start, week.end);
      await interaction.editReply(
        `本周（${week.label}）\n在岗 ${formatDuration(row.voiceMs)}\n共享 ${formatDuration(row.screenMs)}\n覆盖 ${coverageLabel(row.voiceMs, row.screenMs)}`,
      );
      return;
    }
    const { start, end } = dayRange(env.timezone, todayKey(env.timezone));
    const row = await totalsForUser(interaction.user.id, start, end);
    await interaction.editReply(
      `今天\n在岗 ${formatDuration(row.voiceMs)}\n共享 ${formatDuration(row.screenMs)}\n覆盖 ${coverageLabel(row.voiceMs, row.screenMs)}`,
    );
    return;
  }

  if (interaction.commandName === "report" && interaction.options.getSubcommand() === "today") {
    await interaction.deferReply({ ephemeral: true });
    const channel = await client.channels.fetch(env.reportChannelId);
    if (!channel || channel.type !== ChannelType.GuildText) {
      await interaction.editReply("日报频道配置无效，请检查 REPORT_CHANNEL_ID。");
      return;
    }
    await sendDailyReport(channel, todayKey(env.timezone));
    await interaction.editReply("今天的日报已发送到日报频道。");
  }
}
