import { useEffect, useRef, useState } from "react";
import { Send, X } from "lucide-react";
import { Button, IconButton, Segmented } from "@/design/components";
import type { Message, RoomView } from "@/lib/contracts";
import { textLimits } from "@/lib/config/limits";
import { useApp } from "../shell";
import { Progress } from "../Progress";
import { MathText } from "../math";

export function Conversation({
  room,
  send,
  close,
}: {
  room: RoomView;
  send: (text: string) => Promise<void>;
  close: () => void;
}) {
  const [tab, setTab] = useState<"Chat" | "Transcript">("Chat");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const log = useRef<HTMLDivElement>(null),
    composer = useRef<HTMLTextAreaElement>(null);
  const examLocked =
    room.plan.mode === "Exam" &&
    ["LOBBY", "CONCEPT_INTRO", "DIAGNOSTIC_SUBMIT"].includes(room.phase);
  const feed = tab === "Chat" ? room.messages : room.transcripts;
  const { fail, config } = useApp();
  useEffect(() => {
    const el = log.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [tab, feed.length, feed.at(-1)?.text]);
  function author(message: Message) {
    return message.kind === "ai"
      ? config.ai
        ? "AI facilitator"
        : "Practice facilitator"
      : (room.members.find((p) => p.id === message.author)?.name ?? "Student");
  }
  async function post() {
    if (!draft.trim() || sending) return;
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
  return (
    <div className="chat-content">
      <div className="between">
        <Segmented
          label="Conversation"
          value={tab}
          options={[{ value: "Chat" }, { value: "Transcript" }]}
          onChange={setTab}
        />
        <IconButton label="Close conversation" onClick={close}>
          <X size={18} />
        </IconButton>
      </div>
      <div role="log" ref={log} className="log">
        {!feed.length && (
          <p className="small">
            {tab === "Chat"
              ? examLocked
                ? "AI hints open after everyone submits."
                : "Share an idea with your group or ask @AI for a hint."
              : "Speech appears here when a participant enables transcription."}
          </p>
        )}
        {feed.map((message) =>
          message.kind === "system" ? (
            <p className="small ruled" key={message.id}>
              {message.text}
            </p>
          ) : (
            <article key={message.id}>
              <strong className={message.kind === "ai" ? "ai-name" : ""}>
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
      {tab === "Chat" && (
        <div className="group">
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
              <Send size={18} />
            </IconButton>
          </div>
        </div>
      )}
    </div>
  );
}
