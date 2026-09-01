import { ProxyAgent, setGlobalDispatcher } from "undici";
import { ChannelType, Client, Events, GatewayIntentBits } from "discord.js";
import { env } from "./env.js";
import { closeAllOpenSessions } from "./db/queries.js";
import { handleChatCommand, registerCommands } from "./bot/commands.js";
import { handleVoiceStateUpdate, reconcileLiveVoice } from "./bot/voice.js";
import { startDailyReportScheduler } from "./jobs/dailyReport.js";
import { startStatsServer } from "./web/server.js";

if (env.httpsProxy) {
  setGlobalDispatcher(new ProxyAgent(env.httpsProxy));
  console.log(`using proxy ${env.httpsProxy}`);
}

await closeAllOpenSessions("restart");

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates],
});

client.once(Events.ClientReady, async (readyClient) => {
  console.log(`logged in as ${readyClient.user.tag}`);
  await registerCommands();

  const guild = await readyClient.guilds.fetch(env.discordGuildId);
  const channel = await guild.channels.fetch(env.voiceChannelId);
  if (channel?.type === ChannelType.GuildVoice) {
    const live = [...channel.members.values()];
    await reconcileLiveVoice(live);
    console.log(`reconciled ${live.length} member(s) already in duty voice`);
  } else {
    console.warn("VOICE_CHANNEL_ID is not a voice channel");
  }

  startDailyReportScheduler(readyClient);
  startStatsServer();
});

client.on(Events.VoiceStateUpdate, (oldState, newState) => {
  void handleVoiceStateUpdate(oldState, newState);
});

client.on(Events.InteractionCreate, (interaction) => {
  if (!interaction.isChatInputCommand()) {
    return;
  }
  void handleChatCommand(interaction, client).catch((error: unknown) => {
    console.error("command failed", error);
  });
});

await client.login(env.discordToken);
