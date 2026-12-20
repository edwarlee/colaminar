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
  PanelLeft,
  PanelRight,
  DoorOpen,
  LoaderCircle,
} from "lucide-react";
import { Button, Dialog, Field, glass } from "@/design/components";
import type { AiCall, Profile } from "@/lib/contracts";
import { ROOM_CODE, textLimits } from "@/lib/config/limits";
import { api, guest } from "../client";
import { Page, useApp } from "../shell";
import { useI18n } from "../i18n";
import { Participants } from "./Participants";
import { VoiceControls } from "./VoiceControls";
import { AiActivity } from "../AiActivity";
import { Progress } from "../Progress";
import { AgeConfirm } from "../legal";
import { StudyStage } from "./StudyStage";
import { Conversation } from "./Conversation";
import { joinRoom } from "./requests";
import { useRoom } from "./use-room";

export function StudyRoom() {
  const { code: raw } = useParams<{ code: string }>();
  const code = (raw ?? "").toUpperCase();
  const validCode = ROOM_CODE.test(code);
  const { me, busy, run, setMe } = useApp();
  const { m } = useI18n();
  const [joined, setJoined] = useState<{ code: string; profile: Profile }>();
  const user = joined?.code === code ? joined.profile : null;
  async function join(name?: string) {
    if (!validCode) throw Error(m.room.errCode);
    const trimmed = name?.trim();
    if (!me) {
      if (!trimmed) throw Error(m.room.errName);
      await guest(trimmed);
    }
    await joinRoom(code);
    const current = me ?? (await api<{ me: Profile }>("me")).me;
    if (!me && current) setMe(current);
    if (current) setJoined({ code, profile: current });
  }
  useEffect(() => {
    // A successful guest join also updates the shell profile. That update
    // must not issue a second join and remount the freshly opened room.
    if (me && validCode && me.id !== user?.id) void run(() => join());
  }, [me, code, validCode, user?.id]);
  if (!validCode)
    return (
      <Page title={m.room.notFound}>
        <p>{m.room.notFoundDesc}</p>
        <div>
          <Link className="cl-button cl-secondary" href="/">
            {m.room.backHome}
          </Link>
        </div>
      </Page>
    );
  if (user) return <Workspace key={code} code={code} me={user} />;
  if (me && busy) return <Joining />;
  return (
    <Page title={m.room.joinTitle(code)}>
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
            label={m.create.displayName}
            required
            pattern=".*\S.*"
            maxLength={textLimits.displayName}
          />
        )}
        {!me && <AgeConfirm />}
        <div className="cl-row">
          <Button loading={busy} type="submit">
            <Users size={17} /> {busy ? m.room.joining : m.room.joinRoom}
          </Button>
          <Link className="cl-button cl-ghost" href="/">
            {m.room.backHome}
          </Link>
        </div>
      </form>
    </Page>
  );
}

function Joining() {
  const { m } = useI18n();
  return (
    <Page title={m.room.joiningRoom}>
      <div className="cl-row">
        <LoaderCircle aria-hidden size={21} className="joining-indicator" />
        <Link className="cl-button cl-ghost" href="/">
          {m.room.returnHome}
        </Link>
      </div>
    </Page>
  );
}

function Elapsed({ started, label }: { started: number; label: string }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, []);
  const seconds = Math.max(0, Math.floor((now - started) / 1000));
  const parts = [Math.floor(seconds / 60) % 60, seconds % 60];
  if (seconds >= 3600) parts.unshift(Math.floor(seconds / 3600));
  return (
    <span className="elapsed" role="timer" aria-label={label}>
      <Timer size={14} aria-hidden />
      {parts.map((n) => String(n).padStart(2, "0")).join(":")}
    </span>
  );
}

function Workspace({ code, me }: { code: string; me: Profile }) {
  const controller = useRoom(code, me.id);
  return <RoomWorkspace code={code} userId={me.id} controller={controller} />;
}

type ConnectedRoom = ReturnType<typeof useRoom>;
export type RoomController = Omit<ConnectedRoom, "manage"> & {
  manage?: ConnectedRoom["manage"];
  activity?: AiCall[];
  chatBusy?: boolean;
  chatLimit?: number;
};

export function RoomWorkspace({
  code,
  userId,
  controller,
}: {
  code?: string;
  userId: string;
  controller: RoomController;
}) {
  const { run, notify, busy } = useApp();
  const { m } = useI18n();
  const { room, disconnected, act, sendChat, manage, progress } = controller;
  const [pendingEdit, setPendingEdit] = useState(false);
  const [ending, setEnding] = useState(false);
  const [chat, setChatOpen] = useState(false);
  const [compact, setCompact] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [peopleHidden, setPeopleHidden] = useState(false);
  const [chatHidden, setChatHidden] = useState(false);
  const [composeRequest, setComposeRequest] = useState(0);
  const soloInit = useRef<string | null>(null);
  const dock = useRef<HTMLDivElement>(null);
  const [unread, setUnread] = useState(0);
  // In individual mode, start with the conversation closed.
  const isSolo = !!room?.plan.solo;
  useEffect(() => {
    if (!room || soloInit.current === room.id) return;
    soloInit.current = room.id;
    if (room.plan.solo) {
      setChatHidden(true);
    }
  }, [room]);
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
  }, [room?.id, compact, isSolo]);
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
  const chatVisible = compact ? chat : !chatHidden;
  useEffect(() => {
    if (!room) return;
    const incoming = room.messages.filter(
      (message) =>
        message.kind !== "system" &&
        message.author !== userId &&
        message.text !== "…",
    );
    const id = incoming.at(-1)?.id ?? null;
    if (chatVisible) setUnread(0);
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
  }, [room, chatVisible, userId]);
  if (!room) return <Joining />;
  const copy = (s: string) =>
    run(async () => {
      await navigator.clipboard.writeText(s);
      notify(m.room.copied);
    });
  const title = room.title.trim().toLowerCase();
  const words = new Set(title.split(/\s+/));
  const tags = (
    room.plan.subject_tags.length ? room.plan.subject_tags : [room.plan.subject]
  )
    .filter((tag) => {
      const subject = tag.trim().toLowerCase();
      return subject && subject !== title && !words.has(subject);
    })
    .slice(0, 3);
  const soloRoom = !!room.plan.solo;
  const collapsible = compact && room.phase !== "LOBBY" && !soloRoom;
  const showControls = !collapsible || expanded;
  const showPeople = !soloRoom && showControls && (compact || !peopleHidden);
  const showChatDesktop = !compact && !chatHidden;
  const unreadDescription = unread ? m.room.newMessages(unread) : undefined;
  const unreadBadge = unread > 0 && (
    <span className="unread-dot" aria-hidden>
      {unread > 99 ? "99+" : unread}
    </span>
  );
  const speaker = room.members.find((member) => member.voice === "speaking");
  return (
    <main
      className="workspace stack"
      data-solo={soloRoom ? "true" : undefined}
      data-chat-open={showChatDesktop ? "true" : "false"}
    >
      <header className="room-head between">
        <div className="room-head-info">
          {!code && <span className="demo-label">{m.room.demo}</span>}
          <h1>{room.title}</h1>
          <div className="room-head-meta">
            {room.plan.startedAt && (
              <Elapsed
                started={room.plan.startedAt}
                label={m.room.elapsedLabel}
              />
            )}
            {room.phase === "LOBBY" && <span>{m.phases[room.phase]}</span>}
            {controller.activity ? (
              <AiActivity history={controller.activity} />
            ) : (
              code && <AiActivity code={code} />
            )}
            {collapsible && (
              <Button
                variant="ghost"
                className="roster-toggle"
                aria-expanded={expanded}
                onClick={() => setExpanded(!expanded)}
              >
                <Users size={16} /> {m.room.roomCount(room.members.length)}
                {speaker && m.room.speakingSuffix(speaker.name)}{" "}
                <ChevronDown size={15} />
              </Button>
            )}
            {!soloRoom &&
              showControls &&
              tags.map((tag) => (
                <span className="meta-pill" key={tag}>
                  {tag}
                </span>
              ))}
          </div>
        </div>
        {showControls && (
          <div className="cl-row room-head-actions">
            {code && !soloRoom && (
              <>
                <Button
                  variant="secondary"
                  className="code-pill"
                  aria-label={m.room.copyCode(room.code)}
                  onClick={() => copy(room.code)}
                >
                  <Copy size={15} />
                  {room.code}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => copy(location.origin + "/rooms/" + room.code)}
                >
                  <Link2 size={16} />
                  {m.room.invite}
                </Button>
              </>
            )}
            {!compact && !soloRoom && (
              <Button
                variant="ghost"
                className="sidebar-toggle"
                aria-pressed={!peopleHidden}
                aria-label={
                  peopleHidden ? m.room.showStudents : m.room.hideStudents
                }
                title={peopleHidden ? m.room.showStudents : m.room.hideStudents}
                onClick={() => setPeopleHidden((v) => !v)}
              >
                <PanelLeft size={16} />
                {m.room.students}
              </Button>
            )}
            {!compact && (
              <div className="chat-toggle">
                <Button
                  variant="ghost"
                  className="sidebar-toggle"
                  aria-pressed={!chatHidden}
                  aria-label={
                    soloRoom
                      ? m.room.aiChat
                      : chatHidden
                        ? m.room.showChat
                        : m.room.hideChat
                  }
                  aria-description={unreadDescription}
                  title={chatHidden ? m.room.showChat : m.room.hideChat}
                  onClick={() => setChatHidden((v) => !v)}
                >
                  <PanelRight size={16} />
                  {soloRoom ? m.room.aiChat : m.room.chat}
                </Button>
                {chatHidden && unreadBadge}
              </div>
            )}
            {userId === room.host &&
              room.phase !== "LOBBY" &&
              room.phase !== "SYNTHESIZING_MEMORY" && (
                <Button
                  variant="ghost"
                  className="end-session"
                  disabled={busy}
                  onClick={() => setEnding(true)}
                >
                  <DoorOpen size={16} />
                  {m.room.endSession}
                </Button>
              )}
          </div>
        )}
      </header>
      {disconnected && (
        <p role="alert" className={glass("frosted") + " issue"}>
          {m.room.reconnecting}
        </p>
      )}
      <div
        className="work-grid"
        data-people={showPeople ? "visible" : "hidden"}
        data-chat={showChatDesktop ? "visible" : "hidden"}
      >
        {showPeople && (
          <Participants room={room} userId={userId} manage={manage} />
        )}
        <div className="center stack">
          <section
            className={glass("reading") + " stage stack"}
            data-phase={room.phase}
          >
            {/* Reset drafts only when the phase or concept changes. */}
            {progress ? (
              <Progress label={progress} large />
            ) : (
              <StudyStage
                key={room.phase + room.index}
                room={room}
                userId={userId}
                act={act}
                fixedAgenda={!code}
                onPendingEdit={setPendingEdit}
                onExplain={() => {
                  if (compact) setChatOpen(true);
                  else setChatHidden(false);
                  setComposeRequest((request) => request + 1);
                }}
              />
            )}
          </section>
          {((code && !soloRoom) || compact) && (
            <div ref={dock} className="toolbar">
              {code && !soloRoom && room.phase !== "SYNTHESIZING_MEMORY" && (
                <VoiceControls view={room} user={userId} />
              )}
              {compact && (
                <div className="mobile-chat">
                  <Button
                    variant="secondary"
                    aria-label={m.room.conversation}
                    aria-haspopup="dialog"
                    aria-expanded={chat}
                    aria-description={unreadDescription}
                    onClick={() => {
                      setComposeRequest(0);
                      setChatOpen(true);
                    }}
                  >
                    <MessagesSquare size={19} />
                    <span>{m.room.conversation}</span>
                  </Button>
                  {unreadBadge}
                </div>
              )}
            </div>
          )}
        </div>
        <Conversation
          room={room}
          userId={userId}
          send={sendChat}
          busy={controller.chatBusy}
          maxLength={controller.chatLimit}
          compact={compact}
          open={chat}
          hidden={chatHidden}
          composeRequest={composeRequest}
          close={() => setChatOpen(false)}
        />
      </div>
      {ending && (
        <Dialog
          title={m.room.endDialogTitle}
          onDismiss={() => setEnding(false)}
        >
          <p>{soloRoom ? m.room.endDialogSolo : m.room.endDialogGroup}</p>
          {pendingEdit && <p>{m.room.endDialogPending}</p>}
          <div className="cl-row">
            <Button
              variant="danger"
              disabled={pendingEdit || busy}
              onClick={() => {
                setEnding(false);
                void act({ op: "end" });
              }}
            >
              {m.room.endConfirm}
            </Button>
            <Button variant="secondary" onClick={() => setEnding(false)}>
              {m.room.keepStudying}
            </Button>
          </div>
        </Dialog>
      )}
    </main>
  );
}
