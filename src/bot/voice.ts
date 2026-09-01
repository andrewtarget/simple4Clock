import type { GuildMember, VoiceState } from "discord.js";
import { env } from "../env.js";
import {
  endSegment,
  endSession,
  openSession,
  startSegment,
  startSession,
  upsertMember,
} from "../db/queries.js";

function displayName(member: GuildMember): string {
  return member.displayName || member.user.globalName || member.user.username;
}

function inDuty(channelId: string | null): boolean {
  return channelId === env.voiceChannelId;
}

async function syncSegments(userId: string, sessionId: number, state: VoiceState): Promise<void> {
  if (state.streaming) {
    await startSegment(userId, sessionId, "screen");
  } else {
    await endSegment(userId, sessionId, "screen");
  }
  if (state.selfVideo) {
    await startSegment(userId, sessionId, "camera");
  } else {
    await endSegment(userId, sessionId, "camera");
  }
}

export async function handleVoiceStateUpdate(oldState: VoiceState, newState: VoiceState): Promise<void> {
  const member = newState.member ?? oldState.member;
  if (!member || member.user.bot) {
    return;
  }
  if (newState.guild.id !== env.discordGuildId && oldState.guild.id !== env.discordGuildId) {
    return;
  }

  await upsertMember(member.id, displayName(member));

  const wasIn = inDuty(oldState.channelId);
  const nowIn = inDuty(newState.channelId);

  if (!wasIn && nowIn) {
    let session = await openSession(member.id);
    if (!session) {
      await startSession(member.id, env.voiceChannelId);
      session = await openSession(member.id);
    }
    if (session) {
      await syncSegments(member.id, session.id, newState);
    }
    return;
  }

  if (wasIn && !nowIn) {
    const session = await openSession(member.id);
    if (session) {
      await endSession(session.id, "leave");
    }
    return;
  }

  if (nowIn) {
    const session = await openSession(member.id);
    if (session) {
      await syncSegments(member.id, session.id, newState);
    }
  }
}

export async function reconcileLiveVoice(membersInChannel: GuildMember[]): Promise<void> {
  for (const member of membersInChannel) {
    if (member.user.bot) {
      continue;
    }
    await upsertMember(member.id, displayName(member));
    let session = await openSession(member.id);
    if (!session) {
      await startSession(member.id, env.voiceChannelId);
      session = await openSession(member.id);
    }
    if (session) {
      await syncSegments(member.id, session.id, member.voice);
    }
  }
}
