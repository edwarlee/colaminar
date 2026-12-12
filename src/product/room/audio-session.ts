import type { Room } from "livekit-client";
import type { RoomView } from "@/lib/contracts";
import type { VoiceCommand } from "@/lib/room-commands";

type Send = (command: VoiceCommand) => Promise<void>;
// One instance per voice join. close() releases both transports and the microphone.
export class AudioSession {
  room?: Room;
  stream?: MediaStream;
  peers = new Map<string, RTCPeerConnection>();
  audio = new Map<string, HTMLAudioElement>();
  recorder?: MediaRecorder;
  socket?: WebSocket;
  analyser?: AudioContext;
  timer?: ReturnType<typeof setInterval>;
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
    this.stopMeter();
    if (!muted && this.stream) {
      const ctx = (this.analyser = new AudioContext()),
        meter = ctx.createAnalyser();
      ctx.createMediaStreamSource(this.stream).connect(meter);
      const data = new Uint8Array(meter.frequencyBinCount);
      this.timer = setInterval(() => {
        meter.getByteFrequencyData(data);
        const active = data.some((x) => x > 95);
        if (this.speaking !== active) {
          this.speaking = active;
          void this.send({
            op: "voice",
            voice: active ? "speaking" : "live",
          }).catch(this.fail);
        }
      }, 600);
    }
    await this.send({ op: "voice", voice: muted ? "muted" : "live" });
  }
  private stopMeter() {
    clearInterval(this.timer);
    void this.analyser?.close();
    this.analyser = undefined;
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
  async transcribe(token: string, stopped: () => void) {
    if (!this.stream || this.closed || this.muted)
      throw Error("Unmute before enabling transcription.");
    const recorder = (this.recorder = new MediaRecorder(this.stream));
    const base =
      process.env.NEXT_PUBLIC_DEEPGRAM_WS_URL ||
      "wss://api.eu.deepgram.com/v1/listen";
    if (base !== "wss://api.eu.deepgram.com/v1/listen")
      throw Error("Use the Deepgram EU endpoint.");
    const ws = (this.socket = new WebSocket(
      base +
        "?model=nova-3&smart_format=true&interim_results=true&mip_opt_out=true",
      ["bearer", token],
    ));
    ws.onmessage = (e) => {
      const msg = JSON.parse(e.data),
        text = msg.channel?.alternatives?.[0]?.transcript;
      if (msg.is_final && text && this.socket === ws && !this.muted)
        void this.send({ op: "transcripts", text }).catch(this.fail);
    };
    recorder.ondataavailable = (e) => {
      if (e.data.size && ws.readyState === 1) ws.send(e.data);
    };
    await new Promise<void>((resolve, reject) => {
      ws.onopen = () => {
        if (this.socket === ws) {
          recorder.start(250);
          resolve();
        }
      };
      ws.onclose = () => {
        reject(Error("Transcription failed to connect."));
        if (this.socket === ws) {
          this.stopTranscription();
          stopped();
        }
      };
    });
  }
  stopTranscription() {
    if (this.recorder?.state === "recording") this.recorder.stop();
    this.recorder = undefined;
    const ws = this.socket;
    this.socket = undefined;
    ws?.close();
    if (ws) void this.send({ op: "stop-stt" }).catch(() => {});
  }
  close() {
    this.closed = true;
    this.stopTranscription();
    this.stopMeter();
    for (const id of new Set([...this.audio.keys(), ...this.peers.keys()]))
      this.removePeer(id);
    this.stream?.getTracks().forEach((track) => track.stop());
    void this.room?.disconnect();
    void this.send({ op: "voice", voice: "off" }).catch(() => {});
  }
}
