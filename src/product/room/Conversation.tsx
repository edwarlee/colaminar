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
}: {
  room: RoomView;
  send: (text: string, replyTo?: string) => Promise<void>;
  close: () => void;
  compact: boolean;
  open: boolean;
}) {
  const { config, me } = useApp();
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
  const visible = !compact || open;
  const feed = room.messages;
  const latest = feed.at(-1);
  const streaming = feed.some((m) => m.streaming);
  const examLocked =
    room.plan.mode === "Exam" &&
    ["LOBBY", "CONCEPT_INTRO", "DIAGNOSTIC_SUBMIT"].includes(room.phase);
  const asking = /@ai\b/i.test(draft);
  const blocked =
    !draft.trim() || sending || (asking && (examLocked || streaming));
  const rosterKey = JSON.stringify(
    room.members.map(({ id, name, tone }) => [id, name, tone]),
  );
  const members = useMemo(
    () => new Map(room.members.map((m) => [m.id, m])),
    [rosterKey],
  );
  const byId = useMemo(() => new Map(feed.map((m) => [m.id, m])), [feed]);
  function author(m: Message) {
    if (m.kind === "ai")
      return config.ai ? "AI facilitator" : "Practice facilitator";
    return members.get(m.author ?? "")?.name ?? "Student";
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
      setError(
        error instanceof Error
          ? error.message
          : "Message failed. Please try again.",
      );
    } finally {
      setSending(false);
    }
  }
  const entries = useMemo(
    () =>
      visible &&
      feed.map((m, i) => {
        const id = "msg-" + m.id;
        if (m.kind === "system")
          return (
            <p id={id} className="chat-system" key={m.id}>
              {m.text}
            </p>
          );
        const prev = feed[i - 1];
        const ai = m.kind === "ai";
        const grouped =
          !ai &&
          !m.replyTo &&
          m.author &&
          m.author === prev?.author &&
          Date.parse(m.created) - Date.parse(prev.created) < 180000;
        const member = members.get(m.author ?? "");
        const target = m.replyTo ? byId.get(m.replyTo) : undefined;
        const name = author(m);
        return (
          <article
            id={id}
            key={m.id}
            tabIndex={-1}
            aria-label={name}
            className="chat-entry"
            data-grouped={!!grouped}
            data-ai={ai}
            data-streaming={m.streaming}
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
                  {me?.id === m.author && " (you)"}
                </strong>
                <time dateTime={m.created}>
                  {clock.format(new Date(m.created))}
                </time>
              </header>
            )}
            {m.replyTo && (
              <button
                type="button"
                className="quoted"
                disabled={!target}
                onClick={() => {
                  const entry = document.getElementById("msg-" + m.replyTo);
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
                  "Earlier message unavailable"
                )}
              </button>
            )}
            {m.streaming && m.text === "…" ? (
              <span className="thinking" role="status">
                Thinking…
              </span>
            ) : (
              <RichText text={m.text} streaming={m.streaming} />
            )}
            {!m.streaming && (
              <IconButton
                className="reply-action"
                variant="ghost"
                label={"Reply to " + name}
                onClick={() => {
                  setReply(m);
                  composer.current?.focus();
                }}
              >
                <Reply size={15} />
              </IconButton>
            )}
          </article>
        );
      }),
    [visible, feed, me?.id, members, byId, config.ai],
  );
  if (!visible) return null;
  const content = (
    <div
      className="chat-content"
      data-flow={streaming || sending}
      data-asking={asking}
    >
      <header className="notebook-head">
        <h3>Conversation</h3>
        {modal ? (
          <IconButton variant="ghost" label="Close conversation" data-close>
            <X size={19} />
          </IconButton>
        ) : (
          <IconButton
            ref={trigger}
            variant="ghost"
            label="Expand conversation"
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
        aria-label="Group messages"
        tabIndex={0}
        ref={log}
        onScroll={remember}
      >
        {!feed.length && (
          <div className="empty-chat">
            <p>What’s on your mind?</p>
            <span>
              {examLocked
                ? "AI hints open after everyone submits."
                : "Share a thought with your group or ask @AI for a hint."}
            </span>
          </div>
        )}
        {entries}
      </div>
      <div className="composer-wrap">
        {away && (
          <Button className="latest" variant="secondary" onClick={bottom}>
            <ArrowDown size={14} />
            {unread ? unread + " new" : "Latest"}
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
                label="Cancel reply"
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
            <p className="small">
              Remove @AI to send a group message before submission.
            </p>
          )}
          <textarea
            aria-label="Message"
            ref={composer}
            value={draft}
            rows={1}
            placeholder="Message the group"
            maxLength={textLimits.message}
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
          <div className="between">
            <Button
              variant="ghost"
              disabled={
                examLocked || (!asking && draft.length > textLimits.message - 4)
              }
              aria-pressed={asking}
              onClick={() => {
                setDraft(
                  asking ? draft.replace(/@ai\b\s*/i, "") : "@AI " + draft,
                );
                composer.current?.focus();
              }}
            >
              <span className="cl-orb" aria-hidden />
              {examLocked ? "Hints after submission" : "Ask AI"}
            </Button>
            <IconButton
              type="submit"
              variant="primary"
              label="Send message"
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
    <aside className={glass("reading") + " chat"} aria-label="Conversation">
      <ResizeChat />
      {content}
    </aside>
  );
}
