import { AccessToken, TrackSource } from "livekit-server-sdk";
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
