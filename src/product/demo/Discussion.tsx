import { ArrowUp, LockKeyhole, Play, Users } from "lucide-react";
import { Avatar, Button, Facilitator, glass } from "@/design/components";
import { useI18n } from "../i18n";
import { Currents } from "../room/Currents";
import { Experiment } from "./Experiment";
import { useDemoCopy } from "./copy";
import { coaching, type Action, type Session } from "./session";

const tones = { Maya: "mint", Leo: "iris", you: "blue" } as const;
type Student = keyof typeof tones;
type Conversation = Extract<
  Session,
  { phase: "opening" | "reply" | "exchange" | "ready" }
>;
type Turn = { who: Student; text: string };

function Portrait({ who }: { who: Student }) {
  const d = useDemoCopy();
  return (
    <Avatar
      person={{
        name: who === "you" ? d.you : who,
        tone: tones[who],
        status: "Online",
      }}
    />
  );
}

function Message({ who, text }: Turn) {
  const d = useDemoCopy();
  return (
    <div className="demo-line">
      <div className="demo-author" aria-hidden>
        <Portrait who={who} />
      </div>
      <div>
        <strong>{who === "you" ? d.you : who}</strong>
        <p>{text}</p>
      </div>
    </div>
  );
}

function typing(state: Session) {
  if (state.phase === "opening")
    return state.answer === "equal" ? "Leo" : "Maya";
  if (state.phase === "exchange") return state.lines === 1 ? "Leo" : "Maya";
}

export function Group({ state }: { state: Session }) {
  const { m } = useI18n();
  const d = useDemoCopy();
  const initial = state.phase === "private" || state.phase === "submitted";
  const explaining =
    state.phase === "opening" ||
    state.phase === "reply" ||
    state.phase === "exchange" ||
    state.phase === "ready";
  const writer = typing(state);

  function activity(who: Student) {
    if (state.phase === "private" || state.phase === "submitted") {
      const sent =
        who === "you"
          ? state.phase === "submitted"
          : state.peers >= (who === "Maya" ? 1 : 2);
      return sent ? d.submitted : d.thinking;
    }
    if (explaining && who === (state.answer === "equal" ? "you" : "Maya"))
      return d.explaining;
    return m.participants.status.Online;
  }

  return (
    <aside className="demo-side">
      <div className={glass("reading") + " demo-group"}>
        <h2 className="rail-title">
          <Users size={16} />
          {m.participants.heading(3)}
        </h2>
        {(["Maya", "Leo", "you"] as const).map((who) => (
          <div className="person" data-speaking={writer === who} key={who}>
            <Portrait who={who} />
            <div className="demo-identity">
              <strong>{who === "you" ? d.you : who}</strong>
              <span className="small">{activity(who)}</span>
            </div>
          </div>
        ))}
      </div>
      {initial && (
        <p className="demo-greeting">
          <strong>Maya</strong> {d.welcome}
        </p>
      )}
      {explaining ? (
        <section className={glass("reading") + " demo-reference"}>
          <h2>{d.drop}</h2>
          <p>{d.question}</p>
          <Experiment />
        </section>
      ) : (
        <section className={glass("reading") + " demo-notebook"}>
          <div className="notebook-head">
            <h3>{m.chat.title}</h3>
            <Currents />
          </div>
          <div className="demo-notes">
            {initial ? (
              <>
                <Message who="Leo" text={d.hello} />
                <Message who="Maya" text={d.welcome} />
              </>
            ) : (
              "reply" in state && (
                <>
                  <Message who="Maya" text={d.answer[state.reply]} />
                  <Message who="Leo" text={d.followUp} />
                  <Message who="Maya" text={d.resolution} />
                </>
              )
            )}
          </div>
        </section>
      )}
    </aside>
  );
}

export function Discussion({
  state,
  send,
}: {
  state: Conversation;
  send: (action: Action) => void;
}) {
  const { m } = useI18n();
  const d = useDemoCopy();
  const { role, certainty } = coaching(state);
  const writer = typing(state);
  const turns: Turn[] = [];
  if (state.phase !== "opening") {
    turns.push({
      who: role === "teach" ? "Leo" : "Maya",
      text: d.opening[role],
    });
  }
  if ("reply" in state) {
    const responses: Turn[] = [
      { who: "Maya", text: d.answer[state.reply] },
      { who: "Leo", text: d.followUp },
      { who: "Maya", text: d.resolution },
    ];
    turns.push(
      { who: "you", text: d.replies[role][state.reply] },
      ...responses.slice(
        0,
        state.phase === "exchange" ? state.lines : responses.length,
      ),
    );
  }

  return (
    <>
      <div className="speaker-cue demo-speaker">
        <Portrait who={role === "teach" ? "you" : "Maya"} />
        <h1 tabIndex={-1}>
          {role === "teach"
            ? m.stage.yourTurnExplain
            : m.stage.othersTurnExplain("Maya")}
        </h1>
      </div>
      <div className="demo-coach">
        <div className="between">
          <Facilitator label={m.chat.aiFacilitator} />
          <span className="small">
            <LockKeyhole size={13} />
            {m.memory.privateToYou}
          </span>
        </div>
        <p>
          {d.diagnosis[state.answer]} {d.split[role]} {d.coach[role][certainty]}
        </p>
      </div>
      <div className="demo-thread" role="log" aria-label={m.chat.groupMessages}>
        {turns.map((turn, i) => (
          <Message key={i} {...turn} />
        ))}
        {writer && (
          <div key="typing" className="small demo-typing">
            {d.typing(writer)}
            <span aria-hidden>
              <i />
              <i />
              <i />
            </span>
          </div>
        )}
      </div>
      {state.phase === "reply" && (
        <div
          className="demo-replies group"
          role="group"
          aria-label={d.prompt[role]}
        >
          <strong className="field-title">{d.prompt[role]}</strong>
          {(["force", "bundle"] as const).map((reply) => (
            <Button
              key={reply}
              variant="secondary"
              onClick={() => send({ type: "reply", reply })}
            >
              {d.replies[role][reply]}
              <ArrowUp size={18} />
            </Button>
          ))}
        </div>
      )}
      {state.phase === "ready" && (
        <div className="demo-action">
          <Button onClick={() => send({ type: "drop" })}>
            <Play size={16} />
            {d.test}
          </Button>
        </div>
      )}
    </>
  );
}
