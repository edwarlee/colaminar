import {
  AccessToken,
  RoomServiceClient,
  TrackSource,
} from "livekit-server-sdk";
import { Problem, type Profile } from "@/lib/contracts";
import { config } from "@/lib/config/server";
export async function voiceToken(room: string, me: Profile) {
  if (!config.voice) throw new Problem("LiveKit is not configured.", 503);
  const jwt = new AccessToken(
    process.env.LIVEKIT_API_KEY?.trim(),
    process.env.LIVEKIT_API_SECRET?.trim(),
    { identity: me.id, name: me.name, ttl: "10m" },
  );
  jwt.addGrant({
    roomJoin: true,
    room,
    canSubscribe: true,
    canPublish: true,
    canPublishData: false,
    canPublishSources: [TrackSource.MICROPHONE],
  });
  return {
    token: await jwt.toJwt(),
    url: process.env.NEXT_PUBLIC_LIVEKIT_URL?.trim(),
  };
}

// Disconnects a removed student from the voice room. Their token cannot be renewed.
export async function ejectVoice(room: string, identity: string) {
  if (!config.voice) return;
  const host = process.env
    .NEXT_PUBLIC_LIVEKIT_URL!.trim()
    .replace(/^ws(s?):/, "http$1:");
  try {
    await new RoomServiceClient(
      host,
      process.env.LIVEKIT_API_KEY?.trim(),
      process.env.LIVEKIT_API_SECRET?.trim(),
    ).removeParticipant(room, identity);
  } catch {
    // Not in voice, or already gone.
  }
}
