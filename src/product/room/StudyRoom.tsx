"use client";
import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  Timer,
  Copy,
  Link2,
  MessagesSquare,
  Users,
  ChevronDown,
} from "lucide-react";
import { Button, Dialog, Field, IconButton, glass } from "@/design/components";
import { specularProps } from "@/design/appearance";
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
        <div>
          <Link className="cl-button cl-secondary" href="/">
            Back to home
          </Link>
        </div>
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
        <div className="cl-row">
          <Button disabled={busy} type="submit">
            {busy ? "Joining…" : "Join room"}
          </Button>
          <Link className="cl-button cl-ghost" href="/">
            Back to home
          </Link>
        </div>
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
    <span
      className="meta-pill elapsed"
      role="timer"
      aria-label="Session elapsed time"
    >
      <Timer size={14} aria-hidden />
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
  const [pendingEdit, setPendingEdit] = useState(false);
  const [ending, setEnding] = useState(false);
  const [chat, setChatOpen] = useState(false);
  const [compact, setCompact] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const dock = useRef<HTMLDivElement>(null);
  const [unread, setUnread] = useState(0);
  // Reserve the actual dock height as speech controls wrap and model status changes.
  useEffect(() => {
    const toolbar = dock.current;
    const scroller = toolbar?.closest<HTMLElement>(".study");
    if (!toolbar || !scroller) return;
    const observer = new ResizeObserver(() => {
      scroller.style.setProperty("--dock-height", toolbar.offsetHeight + "px");
    });
    observer.observe(toolbar);
    return () => {
      observer.disconnect();
      scroller.style.removeProperty("--dock-height");
    };
  }, [room?.id]);
  const lastMessage = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 860px)");
    const sync = () => {
      setCompact(media.matches);
      if (!media.matches) setChatOpen(false);
    };
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    if (!room) return;
    const incoming = room.messages.filter(
      (message) =>
        message.kind !== "system" &&
        message.author !== me.id &&
        message.text !== "…",
    );
    const id = incoming.at(-1)?.id ?? null;
    if (!compact || chat) setUnread(0);
    else if (
      id &&
      lastMessage.current !== undefined &&
      lastMessage.current !== id
    ) {
      const previous = incoming.findIndex(
        (message) => message.id === lastMessage.current,
      );
      setUnread((n) => n + incoming.length - previous - 1);
    }
    lastMessage.current = id;
  }, [room, compact, chat, me.id]);
  if (!room)
    return (
      <Page title="Joining room…">
        <div>
          <Link className="cl-button cl-ghost" href="/">
            Return home
          </Link>
        </div>
      </Page>
    );
  const copy = (s: string) =>
    run(async () => {
      await navigator.clipboard.writeText(s);
      notify("Copied to clipboard");
    });
  const tags = (
    room.plan.subject_tags.length ? room.plan.subject_tags : [room.plan.subject]
  )
    .filter(
      (tag) =>
        tag && tag.trim().toLowerCase() !== room.title.trim().toLowerCase(),
    )
    .slice(0, 3);
  const collapsible = compact && room.phase !== "LOBBY";
  const showControls = !collapsible || expanded;
  const speaker = room.members.find((member) => member.voice === "speaking");
  return (
    <main className="workspace stack">
      <section
        className={glass("frosted") + " room-head between"}
        {...specularProps()}
      >
        <div className="room-head-info">
          <h1>{room.title}</h1>
          <div className="room-head-meta">
            {room.plan.startedAt && <Elapsed started={room.plan.startedAt} />}
            {showControls && (
              <span className="meta-pill meta-pill-accent">
                {phaseLabels[room.phase]}
              </span>
            )}
            {collapsible && (
              <Button
                variant="ghost"
                className="roster-toggle"
                aria-expanded={expanded}
                onClick={() => setExpanded(!expanded)}
              >
                <Users size={16} /> Room ({room.members.length})
                {speaker && ` · ${speaker.name} speaking`}{" "}
                <ChevronDown size={15} />
              </Button>
            )}
            {showControls &&
              tags.map((tag) => (
                <span className="meta-pill" key={tag}>
                  {tag}
                </span>
              ))}
          </div>
        </div>
        {showControls && (
          <div className="cl-row room-head-actions">
            <Button
              variant="secondary"
              className="code-pill"
              aria-label={"Copy room code " + room.code}
              onClick={() => copy(room.code)}
            >
              <Copy size={15} />
              {room.code}
            </Button>
            <Button
              variant="secondary"
              onClick={() => copy(location.origin + "/rooms/" + room.code)}
            >
              <Link2 size={15} />
              Invite
            </Button>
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
        )}
      </section>
      {disconnected && (
        <p role="alert" className={glass("frosted") + " issue"}>
          Reconnecting to your room…
        </p>
      )}
      <div className="work-grid">
        {showControls && (
          <Participants room={room} userId={me.id} manage={manage} />
        )}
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
                onPendingEdit={setPendingEdit}
              />
            )}
          </section>
          <div ref={dock} className="toolbar">
            {room.phase !== "SYNTHESIZING_MEMORY" && (
              <VoiceControls view={room} user={me.id} />
            )}
            {compact && (
              <div className="mobile-chat">
                <IconButton
                  label="Conversation"
                  aria-haspopup="dialog"
                  aria-expanded={chat}
                  aria-description={unread ? "New messages" : undefined}
                  onClick={() => setChatOpen(true)}
                >
                  <MessagesSquare size={19} />
                  {unread > 0 && (
                    <span className="unread-dot" aria-hidden>
                      {unread > 99 ? "99+" : unread}
                    </span>
                  )}
                </IconButton>
              </div>
            )}
          </div>
        </div>
        <Conversation
          room={room}
          send={sendChat}
          compact={compact}
          open={chat}
          close={() => setChatOpen(false)}
        />
      </div>
      {ending && (
        <Dialog title="End this session?" onDismiss={() => setEnding(false)}>
          <p>
            Everyone will move to the session Memory. You can start a new room
            from it later.
          </p>
          {pendingEdit && (
            <p>Finish saving your check-in before ending the session.</p>
          )}
          <div className="cl-row">
            <Button
              variant="danger"
              disabled={pendingEdit || busy}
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
          </div>
        </Dialog>
      )}
    </main>
  );
}
