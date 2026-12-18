"use client";
import { useEffect, useRef, useState } from "react";
import {
  Button,
  Dialog,
  Segmented,
  VoiceBar,
  glass,
} from "@/design/components";
import type { RoomView } from "@/lib/contracts";
import { speechLanguages, type SpeechLanguage } from "@/lib/speech";
import { useApp } from "../shell";
import { useI18n } from "../i18n";
import { roomRequest } from "./requests";
import { AudioSession } from "./audio-session";

const languages = Object.entries(speechLanguages).map(([value, entry]) => ({
  value: value as SpeechLanguage,
  label: entry.label,
}));

export function VoiceControls({
  view,
  user,
}: {
  view: RoomView;
  user: string;
}) {
  const { config, fail } = useApp();
  const { m } = useI18n();
  const [connected, setConnected] = useState(false);
  const [muted, setMuted] = useState(true);
  const [stt, setTranscribing] = useState(false);
  const [dialog, setDialogOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [loading, setLoading] = useState<number | null>(null);
  const sessionRef = useRef<AudioSession | null>(null);
  const model = speechLanguages[view.language].model;
  const host = view.host === user;

  function leave() {
    sessionRef.current?.close();
    sessionRef.current = null;
    setConnected(false);
    setMuted(true);
    setTranscribing(false);
    setLoading(null);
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
    if (connected) void sessionRef.current?.syncPeers(view);
  }, [view, connected]);
  // The host changed the language. Load the matching model once any pending voice op finishes.
  useEffect(() => {
    const session = sessionRef.current;
    if (
      pending ||
      !stt ||
      !session?.engine ||
      session.engine.language === view.language
    )
      return;
    void perform(async () => {
      const active = await loadModel(session);
      if (!active) setTranscribing(false);
    }, false);
  }, [view.language, stt, pending]);
  async function perform(fn: () => Promise<void>, leaveOnError = true) {
    if (pending) return;
    setPending(true);
    try {
      await fn();
    } catch (e) {
      if (leaveOnError) leave();
      else stopTranscription();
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
    setLoading(null);
  }

  async function toggleMute() {
    if (stt) stopTranscription();
    const session = sessionRef.current;
    if (!session) return;
    await session.mute(!muted);
    if (!session.closed) setMuted(!muted);
  }

  async function loadModel(session: AudioSession) {
    setLoading(0);
    try {
      return await session.transcribe(
        config.speech,
        view.language,
        (fraction) => {
          if (!session.closed) setLoading(fraction);
        },
      );
    } finally {
      setLoading(null);
    }
  }

  async function enableTranscription() {
    setDialogOpen(false);
    const session = sessionRef.current;
    if (!session) return;
    await roomRequest(view.code, { op: "stt", consent: true });
    if (session.closed) return;
    try {
      const started = await loadModel(session);
      if (started && !session.closed) setTranscribing(true);
    } catch (error) {
      session.stopTranscription();
      throw error;
    }
  }

  const languageControl = host ? (
    <Segmented
      label={m.voice.speechLanguage}
      value={view.language}
      options={languages}
      onChange={(language) =>
        void roomRequest(view.code, { op: "language", language }).catch(fail)
      }
    />
  ) : (
    <span className="voice-lang-label">
      {m.voice.speechLanguageValue(speechLanguages[view.language].label)}
    </span>
  );

  return (
    <div className="voice-dock">
      {loading !== null ? (
        <span
          className={glass("frosted") + " voice-status-pill"}
          role="status"
        >
          {m.voice.loadingModel(
            speechLanguages[view.language].label,
            Math.round(loading * 100),
          )}
        </span>
      ) : (
        pending && (
          <span className={glass("frosted") + " voice-status-pill"}>
            {m.voice.connecting}
          </span>
        )
      )}
      {!connected && !pending && loading === null && (
        <span className="small voice-notice">{m.legal.voiceNotice}</span>
      )}
      <VoiceBar
        connected={connected}
        muted={muted}
        transcribing={stt}
        onJoin={connected ? leave : () => perform(joinVoice)}
        onMute={() => perform(toggleMute)}
        onTranscript={() => (stt ? stopTranscription() : setDialogOpen(true))}
        trailing={languageControl}
        labels={{
          join: m.voice.joinVoice,
          leave: m.voice.leaveVoice,
          mute: m.voice.muteMic,
          unmute: m.voice.unmuteMic,
          transcriptionOn: m.voice.transcriptionOn,
          transcriptionOff: m.voice.transcriptionOff,
        }}
      />
      {dialog && (
        <Dialog
          title={m.voice.dialogTitle}
          onDismiss={() => setDialogOpen(false)}
        >
          {!model.browser && config.speech.engine === "moonshine" ? (
            <p>
              {m.voice.unavailable(speechLanguages[view.language].label, host)}
            </p>
          ) : muted ? (
            <p>{m.voice.unmuteFirst}</p>
          ) : (
            <>
              <p>
                {m.voice.privacyP1(
                  speechLanguages[view.language].label,
                  Math.round(model.bytes / 1e6),
                )}
              </p>
              <p>{m.voice.privacyP2}</p>
              <div className="cl-row">
                <Button
                  disabled={pending}
                  onClick={() => perform(enableTranscription, false)}
                >
                  {m.voice.enable}
                </Button>
                <Button variant="secondary" onClick={() => setDialogOpen(false)}>
                  {m.voice.cancel}
                </Button>
              </div>
            </>
          )}
          {(muted || (!model.browser && config.speech.engine === "moonshine")) && (
            <Button variant="secondary" onClick={() => setDialogOpen(false)}>
              {m.voice.cancel}
            </Button>
          )}
        </Dialog>
      )}
    </div>
  );
}
