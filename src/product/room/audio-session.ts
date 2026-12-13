import type { Room } from "livekit-client";
import type { Config, RoomView } from "@/lib/contracts";
import type { VoiceCommand } from "@/lib/room-commands";
import type { SpeechLanguage } from "@/lib/speech";
import { VoiceActivity } from "./speech/activity";
import { openEngine, type SpeechEngine } from "./speech/engines";

type Send = (command: VoiceCommand) => Promise<void>;
// One instance per voice join. close() releases both transports, the microphone and the speech model.
export class AudioSession {
  room?: Room;
  stream?: MediaStream;
  peers = new Map<string, RTCPeerConnection>();
  audio = new Map<string, HTMLAudioElement>();
  activity?: VoiceActivity;
  engine?: SpeechEngine;
  // Loudness of the speech segments since the last finished line, for crosstalk checks.
  levels: number[] = [];
  closed = false;
  muted = true;
  speaking = false;
  lastSignalId = 0;
  constructor(
    public user: string,
    public send: Send,
    public fail: (err: unknown) => void,
  ) {}
  async connect(
    live: boolean,
    token: () => Promise<{ url: string; token: string }>,
    disconnect: () => void,
  ) {
    if (live) {
      const { Room, RoomEvent } = await import("livekit-client");
      const credentials = await token();
      if (this.closed) return;
      const room = (this.room = new Room());
      room
        .on(RoomEvent.TrackSubscribed, (track, _, person) => {
          const audio = track.attach() as HTMLAudioElement;
          this.audio.set(person.identity, audio);
          document.body.append(audio);
          void audio.play().catch(this.fail);
        })
        .on(RoomEvent.TrackUnsubscribed, (track) =>
          track.detach().forEach((el) => el.remove()),
        )
        .on(RoomEvent.Disconnected, () => {
          if (!this.closed) disconnect();
        });
      await room.connect(credentials.url, credentials.token);
      await room.startAudio();
    } else {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.stream.getAudioTracks()[0].enabled = false;
    }
    if (this.closed) {
      this.close();
      return;
    }
    await this.send({ op: "voice", voice: "muted" });
  }
  async mute(muted: boolean) {
    if (this.room) {
      const pub = await this.room.localParticipant.setMicrophoneEnabled(!muted);
      if (!muted && pub?.track)
        this.stream = new MediaStream([pub.track.mediaStreamTrack]);
    } else if (this.stream) this.stream.getAudioTracks()[0].enabled = !muted;
    this.muted = muted;
    this.speaking = false;
    this.stopActivity();
    if (!muted && this.stream)
      this.activity = await VoiceActivity.start(this.stream, {
        speaking: (active) => {
          if (this.speaking === active || this.muted) return;
          this.speaking = active;
          void this.send({
            op: "voice",
            voice: active ? "speaking" : "live",
          }).catch(this.fail);
        },
        segment: (level) => {
          if (!this.engine) return;
          this.levels.push(level);
          this.engine.pause();
        },
        audio: (pcm) => this.engine?.push(pcm),
      });
    await this.send({ op: "voice", voice: muted ? "muted" : "live" });
  }
  private stopActivity() {
    this.activity?.close();
    this.activity = undefined;
  }
  // Host ICE candidates suffice for the credential-free, same-machine demo.
  private async sendDescription(id: string, connection: RTCPeerConnection) {
    await connection.setLocalDescription();
    if (connection.iceGatheringState !== "complete")
      await new Promise<void>((resolve) => {
        const timeout = setTimeout(resolve, 3000);
        connection.onicegatheringstatechange = () => {
          if (connection.iceGatheringState === "complete") {
            clearTimeout(timeout);
            resolve();
          }
        };
      });
    if (!this.closed && connection.localDescription) {
      const { type, sdp } = connection.localDescription;
      if (type === "offer" || type === "answer")
        await this.send({ op: "signal", to: id, data: { type, sdp } });
    }
  }
  private addPeer(id: string) {
    const connection = new RTCPeerConnection();
    this.peers.set(id, connection);
    connection.addTrack(this.stream!.getAudioTracks()[0], this.stream!);
    connection.ontrack = ({ streams }) => {
      const el = new Audio();
      document.body.append(el);
      this.audio.set(id, el);
      el.srcObject = streams[0];
      void el.play().catch(this.fail);
    };
    connection.onconnectionstatechange = () => {
      if (connection.connectionState === "failed") this.removePeer(id);
    };
    return connection;
  }
  private removePeer(id: string) {
    this.peers.get(id)?.close();
    this.peers.delete(id);
    const el = this.audio.get(id);
    if (el) {
      el.pause();
      el.srcObject = null;
      el.remove();
      this.audio.delete(id);
    }
  }
  async syncPeers(view: RoomView) {
    if (this.room || !this.stream || this.closed) return;
    const ids = view.members
      .filter((m) => m.id !== this.user && m.online && m.voice !== "off")
      .map((m) => m.id);
    for (const id of this.peers.keys())
      if (!ids.includes(id)) this.removePeer(id);
    // Exactly one peer initiates each connection, even if both users join together.
    for (const id of ids)
      if (this.user < id && !this.peers.has(id))
        void this.sendDescription(id, this.addPeer(id)).catch(this.fail);
    for (const { id, from, data } of view.signals) {
      if (id <= this.lastSignalId) continue;
      this.lastSignalId = id;
      if (!ids.includes(from)) continue;
      if (data.type === "offer") {
        this.removePeer(from);
        const connection = this.addPeer(from);
        await connection.setRemoteDescription(data);
        await this.sendDescription(from, connection);
      } else {
        const connection = this.peers.get(from);
        if (connection?.signalingState === "have-local-offer")
          await connection.setRemoteDescription(data);
      }
    }
  }
  // Loads the model for the room's language on this device. Only speech segments reach it.
  async transcribe(
    speech: Config["speech"],
    language: SpeechLanguage,
    progress: (fraction: number) => void,
  ) {
    if (!this.stream || this.closed || this.muted || !this.activity)
      throw Error("Unmute before enabling transcription.");
    this.stopTranscription(false);
    const engine = await openEngine(speech, language, {
      progress,
      error: this.fail,
      line: (text, duration) => {
        if (this.engine !== engine || this.muted) return;
        const heard = this.levels.splice(0);
        const level = heard.length
          ? heard.reduce((a, b) => a + b, 0) / heard.length
          : 0;
        void this.send({ op: "utterance", text, duration, level }).catch(
          () => {},
        );
      },
    });
    if (this.closed || this.muted || !this.activity) {
      engine.close();
      throw Error("Unmute before enabling transcription.");
    }
    this.engine = engine;
    this.levels = [];
    this.activity.capture(true);
  }
  stopTranscription(notify = true) {
    this.activity?.capture(false);
    const engine = this.engine;
    this.engine = undefined;
    engine?.close();
    if (engine && notify) void this.send({ op: "stop-stt" }).catch(() => {});
  }
  close() {
    this.closed = true;
    this.stopTranscription();
    this.stopActivity();
    for (const id of new Set([...this.audio.keys(), ...this.peers.keys()]))
      this.removePeer(id);
    this.stream?.getTracks().forEach((track) => track.stop());
    void this.room?.disconnect();
    void this.send({ op: "voice", voice: "off" }).catch(() => {});
  }
}
