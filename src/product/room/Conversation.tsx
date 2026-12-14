import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { MessagesSquare, Send, X } from "lucide-react";
import { Button, IconButton, glass } from "@/design/components";
import type { Message, RoomView } from "@/lib/contracts";
import { textLimits } from "@/lib/config/limits";
import { useApp } from "../shell";
import { Progress } from "../Progress";
import { MathText } from "../math";

export function Conversation({
  room,
  send,
  close,
  compact,
  open,
}: {
  room: RoomView;
  send: (text: string) => Promise<void>;
  close: () => void;
  compact: boolean;
  open: boolean;
}) {
  const sheet = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = sheet.current;
    if (!el || !open) return;
    el.showModal();
    return () => el.close();
  }, [compact, open]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const log = useRef<HTMLDivElement>(null),
    composer = useRef<HTMLTextAreaElement>(null);
  const examLocked =
    room.plan.mode === "Exam" &&
    ["LOBBY", "CONCEPT_INTRO", "DIAGNOSTIC_SUBMIT"].includes(room.phase);
  // Spoken lines reach only the AI. The conversation shows typed messages.
  const feed = room.messages;
  const { fail, config } = useApp();
  useEffect(() => {
    const el = log.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [feed.length, feed.at(-1)?.text, compact, open]);
  function author(message: Message) {
    return message.kind === "ai"
      ? config.ai
        ? "AI facilitator"
        : "Practice facilitator"
      : (room.members.find((p) => p.id === message.author)?.name ?? "Student");
  }
  async function post() {
    if (!draft.trim() || sending || (examLocked && /@ai\b/i.test(draft)))
      return;
    setSending(true);
    const text = draft;
    setDraft("");
    try {
      await send(text);
    } catch (e) {
      setDraft((current) => current || text);
      fail(e);
    } finally {
      setSending(false);
    }
  }
  const content = (
    <div className="chat-content">
      <div className="between">
        <h3 className="rail-title">
          <MessagesSquare size={16} />
          Chat
        </h3>
        <IconButton variant="ghost" label="Close conversation" onClick={close}>
          <X size={18} />
        </IconButton>
      </div>
      <div role="log" ref={log} className="log">
        {!feed.length && (
          <p className="small">
            {examLocked
              ? "AI hints open after everyone submits."
              : "Share an idea with your group or ask @AI for a hint."}
          </p>
        )}
        {feed.map((message) =>
          message.kind === "system" ? (
            <p className="chat-system" key={message.id}>
              {message.text}
            </p>
          ) : (
            <article
              key={message.id}
              className={
                "chat-msg" + (message.kind === "ai" ? " chat-msg-ai" : "")
              }
            >
              <strong className={message.kind === "ai" ? "ai-name" : ""}>
                {message.kind === "ai" && (
                  <span className="chat-ai-dot" aria-hidden />
                )}
                {author(message)}
              </strong>
              {message.kind === "ai" && message.text === "…" ? (
                <Progress label="Thinking" />
              ) : (
                <p>
                  <MathText text={message.text} />
                </p>
              )}
            </article>
          ),
        )}
      </div>
      <div className="group chat-composer">
        <textarea
          ref={composer}
          rows={2}
          className="cl-input"
          aria-label="Message"
          value={draft}
          maxLength={textLimits.message}
          placeholder="Message the group"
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
            disabled={examLocked}
            title={
              examLocked ? "AI hints open after everyone submits" : undefined
            }
            onClick={() => {
              setDraft(draft.startsWith("@AI ") ? draft : "@AI " + draft);
              composer.current?.focus();
            }}
          >
            {examLocked ? "Hints after submission" : "Ask AI"}
          </Button>
          <IconButton
            variant="primary"
            label="Send message"
            disabled={
              sending || !draft.trim() || (examLocked && /@ai\b/i.test(draft))
            }
            onClick={post}
          >
            <Send size={17} />
          </IconButton>
        </div>
      </div>
    </div>
  );

  return compact ? (
    <dialog
      ref={sheet}
      className={glass("frosted") + " chat"}
      aria-label="Conversation"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      {content}
    </dialog>
  ) : (
    <aside className={glass("reading") + " chat"}>{content}</aside>
  );
}
