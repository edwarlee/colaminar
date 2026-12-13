"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Timer, Copy, Link2, MessagesSquare } from "lucide-react";
import { Button, Dialog, Field, IconButton, glass } from "@/design/components";
import { phaseLabels, type Profile } from "@/lib/contracts";
import { ROOM_CODE, textLimits } from "@/lib/config/limits";
import { api, guest } from "../client";
import { Page, useApp } from "../shell";
import { Participants } from "./Participants";
import { VoiceControls } from "./VoiceControls";
import { Progress } from "../Progress";
import { StudyStage } from "./StudyStage";
import { Conversation } from "./Conversation";
import { joinRoom } from "./requests";
import { useRoom } from "./use-room";

export function StudyRoom() {
  const { code: raw } = useParams<{ code: string }>();
  const code = (raw ?? "").toUpperCase();
  const validCode = ROOM_CODE.test(code);
  const { me, busy, run, setMe } = useApp();
  const [user, setJoinedUser] = useState<Profile | null>(null);
  async function join(name?: string) {
    if (!validCode) throw Error("Enter a six-character room code.");
    const trimmed = name?.trim();
    if (!me) {
      if (!trimmed) throw Error("Enter your display name.");
      await guest(trimmed);
    }
    await joinRoom(code);
    const current = me ?? (await api<{ me: Profile }>("me")).me;
    if (!me && current) setMe(current);
    setJoinedUser(current);
  }
  useEffect(() => {
    setJoinedUser(null);
    if (me && validCode) void run(() => join());
  }, [me, code, validCode]);
  if (!validCode)
    return (
      <Page title="Room not found">
        <p>Room codes are six letters or numbers.</p>
        <Link className="cl-button cl-secondary" href="/">
          Back to home
        </Link>
      </Page>
    );
  if (user) return <Workspace code={code} me={user} />;
  return (
    <Page title={"Join " + code}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          const name = new FormData(e.currentTarget).get("name");
          void run(() => join(String(name ?? "").trim()));
        }}
      >
        {!me && (
          <Field
            name="name"
            label="Display name"
            required
            pattern=".*\S.*"
            maxLength={textLimits.displayName}
          />
        )}
        <Button disabled={busy} type="submit">
          {busy ? "Joining…" : "Join room"}
        </Button>
        <Link href="/">Back to home</Link>
      </form>
    </Page>
  );
}

function Elapsed({ started }: { started: number }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, []);
  const seconds = Math.max(0, Math.floor((now - started) / 1000));
  const parts = [Math.floor(seconds / 60) % 60, seconds % 60];
  if (seconds >= 3600) parts.unshift(Math.floor(seconds / 3600));
  return (
    <span className="elapsed" role="timer" aria-label="Session elapsed time">
      <Timer size={15} aria-hidden />
      {parts.map((n) => String(n).padStart(2, "0")).join(":")}
    </span>
  );
}

function Workspace({ code, me }: { code: string; me: Profile }) {
  const { run, notify, busy } = useApp();
  const { room, disconnected, act, sendChat, manage, progress } = useRoom(
    code,
    me.id,
  );
  const [ending, setEnding] = useState(false);
  const [chat, setChatOpen] = useState(false);
  useEffect(() => {
    if (!chat) return;
    const origin = document.activeElement;
    document
      .querySelector<HTMLButtonElement>(
        '.chat [aria-label="Close conversation"]',
      )
      ?.focus();
    const listener = (e: KeyboardEvent) => {
      if (e.key === "Escape") setChatOpen(false);
    };
    window.addEventListener("keydown", listener);
    return () => {
      window.removeEventListener("keydown", listener);
      if (origin instanceof HTMLElement) origin.focus();
    };
  }, [chat]);
  if (!room)
    return (
      <Page title="Joining room…">
        <Link href="/">Return home</Link>
      </Page>
    );
  const copy = (s: string) =>
    run(async () => {
      await navigator.clipboard.writeText(s);
      notify("Copied to clipboard");
    });
  return (
    <main className="workspace stack">
      <section className={glass("frosted") + " room-head between"}>
        <div className="group">
          <h1>{room.title}</h1>
          <p className="small session-meta">
            {room.plan.startedAt && <Elapsed started={room.plan.startedAt} />}
            <span>
              {phaseLabels[room.phase]} ·{" "}
              {room.plan.subject_tags.join(" · ") || room.plan.subject}
            </span>
          </p>
        </div>
        <div className="cl-row">
          <Button
            variant="secondary"
            aria-label={"Copy room code " + room.code}
            onClick={() => copy(room.code)}
          >
            <Copy size={18} />
            {room.code}
          </Button>
          <Button
            variant="secondary"
            onClick={() => copy(location.origin + "/rooms/" + room.code)}
          >
            <Link2 size={18} />
            Invite
          </Button>
          <div className="mobile-chat">
            <IconButton
              label="Conversation"
              aria-expanded={chat}
              onClick={() => setChatOpen(true)}
            >
              <MessagesSquare size={18} />
            </IconButton>
          </div>
          {me.id === room.host &&
            room.phase !== "LOBBY" &&
            room.phase !== "SYNTHESIZING_MEMORY" && (
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => setEnding(true)}
              >
                End session
              </Button>
            )}
        </div>
      </section>
      {disconnected && <p role="alert">Reconnecting to your room…</p>}
      <div className="work-grid">
        <Participants room={room} userId={me.id} manage={manage} />
        <div className="center stack">
          <section
            className={glass("reading") + " stage stack"}
            data-phase={room.phase}
          >
            {/* Reset drafts only when the phase or concept changes. */}
            {progress ? (
              <Progress label={progress} large={progress.includes("Memory")} />
            ) : (
              <StudyStage
                key={room.phase + room.index}
                room={room}
                userId={me.id}
                act={act}
              />
            )}
          </section>
          <div className="toolbar cl-row">
            {room.phase !== "SYNTHESIZING_MEMORY" && (
              <VoiceControls view={room} user={me.id} />
            )}
          </div>
        </div>
        <aside className={glass("frosted") + " chat " + (chat ? "opened" : "")}>
          <Conversation
            room={room}
            send={sendChat}
            close={() => setChatOpen(false)}
          />
        </aside>
      </div>
      {ending && (
        <Dialog title="End this session?" onDismiss={() => setEnding(false)}>
          <p>
            Everyone will move to the session Memory. You can start a new room
            from it later.
          </p>
          <Button
            variant="danger"
            onClick={() => {
              setEnding(false);
              void act({ op: "end" });
            }}
          >
            End and generate Memory
          </Button>
          <Button variant="secondary" onClick={() => setEnding(false)}>
            Keep studying
          </Button>
        </Dialog>
      )}
    </main>
  );
}
