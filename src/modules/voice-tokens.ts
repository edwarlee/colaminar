import { AccessToken, TrackSource } from "livekit-server-sdk";
import { Problem, type Profile } from "@/lib/contracts";
import { config } from "@/lib/config/server";
export async function voiceToken(room: string, me: Profile) {
  if (!config.voice) throw new Problem("LiveKit is not configured.");
  const jwt = new AccessToken(
    process.env.LIVEKIT_API_KEY,
    process.env.LIVEKIT_API_SECRET,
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
  return { token: await jwt.toJwt(), url: process.env.NEXT_PUBLIC_LIVEKIT_URL };
}
export async function speechToken() {
  if (!config.stt)
    throw new Problem("Set DEEPGRAM_API_KEY to enable transcription.");
  const response = await fetch("https://api.eu.deepgram.com/v1/auth/grant", {
    method: "POST",
    headers: {
      Authorization: "Token " + process.env.DEEPGRAM_API_KEY,
      "Content-Type": "application/json",
    },
    body: "{}",
  });
  if (!response.ok)
    throw new Problem("Deepgram EU could not authorize transcription.", 502);
  return { token: (await response.json()).access_token };
}
