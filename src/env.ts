import { config } from "dotenv";
import { resolve } from "node:path";

config({ path: resolve(process.cwd(), ".env") });

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required env ${name}`);
  }
  return value;
}

function optional(name: string, fallback: string): string {
  const value = process.env[name]?.trim();
  return value && value.length > 0 ? value : fallback;
}

export const env = {
  discordToken: required("DISCORD_TOKEN"),
  discordClientId: optional("DISCORD_CLIENT_ID", "1544290744439668818"),
  discordPublicKey: optional(
    "DISCORD_PUBLIC_KEY",
    "6bed011efa3e988404ea125346a6e9ff9b29bfbcb0372a984f1721708d18421b",
  ),
  discordGuildId: required("DISCORD_GUILD_ID"),
  voiceChannelId: required("VOICE_CHANNEL_ID"),
  reportChannelId: required("REPORT_CHANNEL_ID"),
  statsToken: required("STATS_TOKEN"),
  statsBind: optional("STATS_BIND", "127.0.0.1"),
  statsPort: Number(optional("STATS_PORT", "3000")),
  reportHour: Number(optional("REPORT_HOUR", "21")),
  timezone: optional("TZ", "Asia/Shanghai"),
  httpsProxy: process.env.HTTPS_PROXY?.trim() || "",
  databasePath: optional("DATABASE_PATH", "./data/simple4clock.sqlite"),
};
