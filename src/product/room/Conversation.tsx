import {
  memo,
  useMemo,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useId,
} from "react";
import { ArrowDown, ArrowUp, Maximize2, Reply, X } from "lucide-react";
import { Button, IconButton, glass, tones } from "@/design/components";
import type { Message, RoomView } from "@/lib/contracts";
import { textLimits } from "@/lib/config/limits";
import { useApp } from "../shell";
import { useI18n } from "../i18n";
import { MathText, RichText } from "../math";
import { ReadingSheet, ResizeChat } from "./ConversationFrame";

const clock = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit",
  minute: "2-digit",
});
const Currents = memo(function Currents() {
  const id = useId();
  return (
    <svg
      className="chat-currents"
      viewBox="0 0 360 52"
      preserveAspectRatio="none"
      aria-hidden
    >
      <defs>
        <linearGradient id={id}>
          <stop stopColor="var(--mint)" />
          <stop offset=".33" stopColor="var(--sky)" />
          <stop offset=".57" stopColor="var(--accent)" />
          <stop offset=".81" stopColor="var(--iris)" />
          <stop offset="1" stopColor="var(--rose)" />
        </linearGradient>
      </defs>
      {[0, 1, 2].map((band) => (
        <g key={band} fill="none" stroke={"url(#" + id + ")"} strokeWidth=".85">
          {Array.from({ length: 6 }, (_, i) => {
            const n = band * 6 + i;
            return (
              <path
                key={i}
                opacity={0.22 + i * 0.083}
                d={`M-8 ${26 + n * 0.8} C60 ${-22 + n * 4} 96 ${75 - n * 3} 178 ${24 + n * 0.25} S282 ${62 - n * 5} 368 ${18 + n * 1.35}`}
              />
            );
          })}
        </g>
      ))}
    </svg>
  );
});

function preview(message: Message) {
  const excerpt = message.text
    .split(/\n\s*\n/)[0]
    .replace(/\s+/g, " ")
    .replace(/^#{1,6} /, "");
  return (
    <MathText
      text={excerpt.length > 160 ? excerpt.slice(0, 160) + "…" : excerpt}
    />
  );
}

export function Conversation({
  room,
  send,
  close,
  compact,
  open,
  hidden = false,
  userId,
  busy = false,
  maxLength = textLimits.message,
}: {
  room: RoomView;
  send: (text: string, replyTo?: string) => Promise<void>;
  close: () => void;
  compact: boolean;
  open: boolean;
  hidden?: boolean;
  userId: string;
  busy?: boolean;
  maxLength?: number;
}) {
  const { config } = useApp();
  const { m } = useI18n();
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [draft, setDraft] = useState("");
  const [reply, setReply] = useState<Message>();
  const [sending, setSending] = useState(false);
  const [pulse, setPulse] = useState(0);
  const [unread, setUnread] = useState(0);
  const [away, setAway] = useState(false);
  const log = useRef<HTMLDivElement>(null),
    composer = useRef<HTMLTextAreaElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const restore = useRef(false);
  const pinned = useRef(true);
  const last = useRef<string | undefined>(undefined);
  const anchor = useRef<{ id: string; offset: number } | null>(null);
  const modal = compact || expanded;
  const visible = compact ? open : !hidden;
  const feed = room.messages;
  const latest = feed.at(-1);
  const streaming = feed.some((m) => m.streaming);
  const examLocked =
    room.plan.mode === "Exam" &&
    ["LOBBY", "CONCEPT_INTRO", "DIAGNOSTIC_SUBMIT"].includes(room.phase);
  const asking = /@ai\b/i.test(draft);
  const blocked =
    !draft.trim() ||
    draft.length > maxLength ||
    busy ||
    sending ||
    (asking && (examLocked || streaming));
  const rosterKey = JSON.stringify(
    room.members.map(({ id, name, tone }) => [id, name, tone]),
  );
  const members = useMemo(
    () => new Map(room.members.map((m) => [m.id, m])),
    [rosterKey],
  );
  const byId = useMemo(() => new Map(feed.map((m) => [m.id, m])), [feed]);
  function author(msg: Message) {
    if (msg.kind === "ai")
      return config.ai ? m.chat.aiFacilitator : m.chat.practiceFacilitator;
    return members.get(msg.author ?? "")?.name ?? m.chat.student;
  }
  function bottom() {
    const el = log.current;
    if (el) el.scrollTop = el.scrollHeight;
    pinned.current = true;
    setAway(false);
    setUnread(0);
  }
  function remember() {
    const el = log.current;
    if (!el) return;
    pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 32;
    setAway(!pinned.current);
    if (pinned.current) setUnread(0);
  }
  function savePosition() {
    const el = log.current;
    if (!el || pinned.current) return;
    const top = el.getBoundingClientRect().top;
    const entry = Array.from(el.children).find(
      (c) => c.getBoundingClientRect().bottom > top,
    );
    anchor.current = entry
      ? { id: entry.id, offset: entry.getBoundingClientRect().top - top }
      : null;
  }
  useEffect(() => {
    if (compact) setExpanded(false);
  }, [compact]);
  useLayoutEffect(() => {
    last.current = latest?.id;
    if (!visible) return;
    if (!modal && restore.current) {
      trigger.current?.focus({ preventScroll: true });
      restore.current = false;
    }
    const el = log.current!;
    if (pinned.current) bottom();
    else if (anchor.current) {
      const entry = document.getElementById(anchor.current.id);
      if (entry)
        el.scrollTop +=
          entry.getBoundingClientRect().top -
          el.getBoundingClientRect().top -
          anchor.current.offset;
    }
    const observer = new ResizeObserver(() => {
      if (pinned.current) el.scrollTop = el.scrollHeight;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [visible, modal]);
  useLayoutEffect(() => {
    if (!visible) return;
    const el = log.current!;
    if (pinned.current) el.scrollTop = el.scrollHeight;
    if (latest && last.current !== latest.id) {
      const index = feed.findIndex((m) => m.id === last.current);
      if (index >= 0 || !last.current) {
        const incoming = feed.slice(index + 1);
        if (!pinned.current)
          setUnread(
            (n) => n + incoming.filter((m) => m.kind !== "system").length,
          );
        if (
          !matchMedia("(prefers-reduced-motion: reduce)").matches &&
          document.documentElement.dataset.still !== "true"
        ) {
          for (const m of incoming.slice(-3)) {
            document
              .getElementById("msg-" + m.id)
              ?.classList.add("just-arrived");
          }
        }
      }
      last.current = latest.id;
    }
  }, [feed, latest, visible]);
  useLayoutEffect(() => {
    const el = composer.current;
    if (!el) return;
    if (!CSS.supports("field-sizing", "content")) {
      el.style.height = "auto";
      el.style.height = el.scrollHeight + "px";
    }
  }, [draft, visible, modal]);
  async function post() {
    if (blocked) return;
    const text = draft;
    const parent = reply;
    setError("");
    setReply(undefined);
    setSending(true);
    setPulse((n) => n + 1);
    setDraft("");
    bottom();
    try {
      await send(text, parent?.id);
    } catch (error) {
      setDraft((current) => current || text);
      setReply((current) => current ?? parent);
      setError(error instanceof Error ? error.message : m.chat.sendFailed);
    } finally {
      setSending(false);
    }
  }
  const entries = useMemo(
    () =>
      visible &&
      feed.map((msg, i) => {
        const id = "msg-" + msg.id;
        if (msg.kind === "system")
          return (
            <p id={id} className="chat-system" key={msg.id}>
              {msg.text}
            </p>
          );
        const prev = feed[i - 1];
        const ai = msg.kind === "ai";
        const grouped =
          !ai &&
          !msg.replyTo &&
          msg.author &&
          msg.author === prev?.author &&
          Date.parse(msg.created) - Date.parse(prev.created) < 180000;
        const member = members.get(msg.author ?? "");
        const target = msg.replyTo ? byId.get(msg.replyTo) : undefined;
        const name = author(msg);
        return (
          <article
            id={id}
            key={msg.id}
            tabIndex={-1}
            aria-label={name}
            className="chat-entry"
            data-grouped={!!grouped}
            data-ai={ai}
            data-streaming={msg.streaming}
          >
            {!grouped && (
              <header>
                {ai ? (
                  <span className="cl-orb" aria-hidden />
                ) : (
                  <span
                    className="cl-avatar"
                    aria-hidden
                    data-tone={tones[(member?.tone ?? 0) % tones.length]}
                  >
                    {[...name][0]}
                  </span>
                )}
                <strong>
                  {name}
                  {userId === msg.author && m.chat.you}
                </strong>
                <time dateTime={msg.created}>
                  {clock.format(new Date(msg.created))}
                </time>
              </header>
            )}
            {msg.replyTo && (
              <button
                type="button"
                className="quoted"
                disabled={!target}
                onClick={() => {
                  const entry = document.getElementById("msg-" + msg.replyTo);
                  if (entry && log.current) {
                    entry.focus({ preventScroll: true });
                    log.current.scrollTop +=
                      entry.getBoundingClientRect().top -
                      log.current.getBoundingClientRect().top -
                      16;
                  }
                }}
              >
                <Reply size={14} />
                {target ? (
                  <span>
                    <b>{author(target)}</b> {preview(target)}
                  </span>
                ) : (
                  m.chat.earlierUnavailable
                )}
              </button>
            )}
            {msg.streaming && msg.text === "…" ? (
              <span className="thinking" role="status">
                {m.chat.thinking}
              </span>
            ) : (
              <RichText text={msg.text} streaming={msg.streaming} />
            )}
            {!msg.streaming && (
              <IconButton
                className="reply-action"
                variant="ghost"
                label={m.chat.replyTo(name)}
                onClick={() => {
                  setReply(msg);
                  composer.current?.focus();
                }}
              >
                <Reply size={15} />
              </IconButton>
            )}
          </article>
        );
      }),
    [visible, feed, userId, members, byId, config.ai, m],
  );
  if (!visible) return null;
  const soloRoom = !!room.plan.solo;
  const content = (
    <div
      className="chat-content"
      data-flow={streaming || sending || busy}
      data-asking={asking}
    >
      <header className="notebook-head">
        <h3>{m.chat.title}</h3>
        {modal ? (
          <IconButton
            variant="ghost"
            label={m.chat.closeConversation}
            data-close
          >
            <X size={19} />
          </IconButton>
        ) : (
          <IconButton
            ref={trigger}
            variant="ghost"
            label={m.chat.expandConversation}
            onClick={() => {
              savePosition();
              setExpanded(true);
            }}
          >
            <Maximize2 size={17} />
          </IconButton>
        )}
        <Currents />
        {pulse > 0 && (
          <span aria-hidden key={pulse} className="current-glint" />
        )}
      </header>
      <div
        className="log"
        role="log"
        aria-label={m.chat.groupMessages}
        tabIndex={0}
        ref={log}
        onScroll={remember}
      >
        {!feed.length && (
          <div className="empty-chat">
            <p>{m.chat.emptyTitle}</p>
            <span>
              {examLocked
                ? m.chat.emptyExam
                : soloRoom
                  ? m.chat.emptySolo
                  : m.chat.emptyLearn}
            </span>
          </div>
        )}
        {entries}
      </div>
      <div className="composer-wrap">
        {away && (
          <Button className="latest" variant="secondary" onClick={bottom}>
            <ArrowDown size={14} />
            {unread ? m.chat.newCount(unread) : m.chat.latest}
          </Button>
        )}
        <form
          className="chat-composer"
          onSubmit={(e) => {
            e.preventDefault();
            void post();
          }}
        >
          {reply && (
            <div className="reply-preview">
              <Reply size={15} />
              <span>
                <b>{author(reply)}</b> {preview(reply)}
              </span>
              <IconButton
                variant="ghost"
                label={m.chat.cancelReply}
                onClick={() => {
                  setReply(undefined);
                  composer.current?.focus();
                }}
              >
                <X size={14} />
              </IconButton>
            </div>
          )}
          {error && (
            <p role="alert" className="small">
              {error}
            </p>
          )}
          {examLocked && asking && (
            <p className="small">{m.chat.examRemoveAi}</p>
          )}
          <textarea
            aria-label={m.chat.messageLabel}
            ref={composer}
            value={draft}
            rows={1}
            placeholder={
              soloRoom ? m.chat.placeholderSolo : m.chat.placeholderGroup
            }
            maxLength={maxLength}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                void post();
              }
            }}
          />
          {(asking || (!room.code && draft.trim())) && config.ai && (
            <p className="small" role="note">
              {m.legal.aiNotice}
            </p>
          )}
          <div className="between">
            <Button
              variant="ghost"
              disabled={examLocked || (!asking && draft.length > maxLength - 4)}
              aria-pressed={asking}
              onClick={() => {
                setDraft(
                  asking ? draft.replace(/@ai\b\s*/i, "") : "@AI " + draft,
                );
                composer.current?.focus();
              }}
            >
              <span className="cl-orb" aria-hidden />
              {examLocked ? m.chat.hintsAfterSubmit : m.chat.askAi}
            </Button>
            <IconButton
              type="submit"
              variant="primary"
              label={m.chat.sendMessage}
              disabled={blocked}
            >
              <ArrowUp size={19} />
            </IconButton>
          </div>
        </form>
      </div>
    </div>
  );
  return modal ? (
    <ReadingSheet
      compact={compact}
      close={() => {
        savePosition();
        if (compact) close();
        else {
          restore.current = true;
          setExpanded(false);
        }
      }}
    >
      {content}
    </ReadingSheet>
  ) : (
    <aside className={glass("reading") + " chat"} aria-label={m.chat.title}>
      <ResizeChat />
      {content}
    </aside>
  );
}
