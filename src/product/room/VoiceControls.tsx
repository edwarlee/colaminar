import { useEffect, useRef, useState } from "react";
import { Button, Dialog, VoiceBar } from "@/design/components";
import type { RoomView } from "@/lib/contracts";
import { useApp } from "../shell";
import { roomRequest } from "./requests";
import { AudioSession } from "./audio-session";

export function VoiceControls({
  view,
  user,
}: {
  view: RoomView;
  user: string;
}) {
  const { config, fail } = useApp();
  const [connected, setConnected] = useState(false);
  const [muted, setMuted] = useState(true);
  const [stt, setTranscribing] = useState(false);
  const [dialog, setDialogOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const sessionRef = useRef<AudioSession | null>(null);

  function leave() {
    sessionRef.current?.close();
    sessionRef.current = null;
    setConnected(false);
    setMuted(true);
    setTranscribing(false);
    setDialogOpen(false);
  }
  useEffect(() => {
    const close = () => sessionRef.current?.close();
    window.addEventListener("pagehide", close);
    return () => {
      window.removeEventListener("pagehide", close);
      close();
    };
  }, []);
  useEffect(() => {
    if (connected) void sessionRef.current?.syncPeers(view).catch(fail);
  }, [view, connected]);
  async function perform(fn: () => Promise<void>) {
    if (pending) return;
    setPending(true);
    try {
      await fn();
    } catch (e) {
      leave();
      fail(e);
    } finally {
      setPending(false);
    }
  }

  async function joinVoice() {
    const session = new AudioSession(
      user,
      (command) => roomRequest(view.code, command),
      fail,
    );
    sessionRef.current = session;
    session.lastSignalId = view.signals.at(-1)?.id ?? 0;
    await session.connect(
      config.voice,
      () => roomRequest(view.code, { op: "voice-token" }),
      leave,
    );
    if (!session.closed) setConnected(true);
  }

  function stopTranscription() {
    sessionRef.current?.stopTranscription();
    setTranscribing(false);
  }

  async function toggleMute() {
    if (stt) stopTranscription();
    await sessionRef.current?.mute(!muted);
    setMuted(!muted);
  }

  async function enableTranscription() {
    setDialogOpen(false);
    const { token } = await roomRequest(view.code, {
      op: "stt-token",
      consent: true,
    });
    await sessionRef.current?.transcribe(token, () => {
      setTranscribing(false);
      fail(Error("Transcription stopped. Reconnect to resume."));
    });
    setTranscribing(true);
  }

  return (
    <div className="group">
      <VoiceBar
        connected={connected}
        muted={muted}
        transcribing={stt}
        onJoin={connected ? leave : () => perform(joinVoice)}
        onMute={() => perform(toggleMute)}
        onTranscript={() => (stt ? stopTranscription() : setDialogOpen(true))}
      />
      {pending && <span className="small">Connecting…</span>}
      {dialog && (
        <Dialog
          title="Enable transcription?"
          onDismiss={() => setDialogOpen(false)}
        >
          {!config.stt ? (
            <p>
              Transcription is unavailable. Connect Deepgram EU in the server
              configuration.
            </p>
          ) : muted ? (
            <p>Unmute your microphone first, then choose transcription.</p>
          ) : (
            <>
              <p>
                Your microphone audio will stream to Deepgram EU. Final text is
                shared with the group and used for AI coaching and Memory.
                Colaminar does not save raw audio. Mute or leave to stop.
              </p>
              <Button
                disabled={pending}
                onClick={() => perform(enableTranscription)}
              >
                Enable transcription
              </Button>
            </>
          )}
          <Button variant="secondary" onClick={() => setDialogOpen(false)}>
            Cancel
          </Button>
        </Dialog>
      )}
    </div>
  );
}
