import { useEffect, useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { AnswerChoices } from "./AnswerChoices";
import { Agenda, FormatPicker } from "./Agenda";
import { NextProblem } from "./NextProblem";
import { PersonalFeedback } from "./PersonalFeedback";
import { Progress } from "../Progress";
import { roomTiming, textLimits } from "@/lib/config/limits";
import {
  phaseLabels,
  type CheckIn,
  type Format,
  type Phase,
  type RoomView,
} from "@/lib/contracts";
import { hasUsableProblem } from "@/lib/math";
import {
  Button,
  Confidence,
  Comprehension,
  Facilitator,
  PrivateAnswer,
} from "@/design/components";
import type { StudyCommand } from "@/lib/room-commands";
import { useApp } from "../shell";
import { MathText, RichText } from "../math";
import { ParticipantAvatar } from "./Participants";

export type StageProps = {
  room: RoomView;
  userId: string;
  act: (command: StudyCommand) => Promise<boolean>;
};

const studyBeats: Phase[] = [
  "CONCEPT_INTRO",
  "DIAGNOSTIC_SUBMIT",
  "PEER_EXPLAIN",
  "COMPREHENSION_CHECK",
];

function PhaseRail({ room }: { room: RoomView }) {
  const steps = studyBeats.filter(
    (phase) =>
      phase !== "PEER_EXPLAIN" ||
      room.members.length > 1 ||
      room.phase === phase,
  );
  const activeIndex = steps.indexOf(room.phase);
  if (activeIndex < 0) return null;
  return (
    <ul className="phase-rail" aria-label="Study loop progress">
      {steps.map((beat, index) => {
        const state =
          index < activeIndex
            ? "done"
            : index === activeIndex
              ? "active"
              : "upcoming";
        return (
          <li
            key={beat}
            className="phase-step"
            data-state={state}
            aria-current={state === "active" ? "step" : undefined}
          >
            <span className="phase-step-num" aria-hidden>
              {state === "done" ? <Check size={11} /> : index + 1}
            </span>
            <span>{phaseLabels[beat]}</span>
          </li>
        );
      })}
    </ul>
  );
}

type CheckProps = StageProps & { onPendingEdit: (pending: boolean) => void };
export function StudyStage(props: CheckProps) {
  const { room, userId } = props;
  const isHost = room.host === userId;
  const concept = room.plan.concepts[room.index];
  const [format, setFormat] = useState<Format>(concept?.format ?? "Auto");
  const { busy } = useApp();
  const job = room.plan.pending;
  if (job && Date.now() - job.started < roomTiming.memoryRetryMs)
    return <Progress label={job.label} started={job.started} />;
  if (room.phase === "SYNTHESIZING_MEMORY" || room.phase === "COMPLETED")
    return (
      <>
        <Progress large label="Creating your session Memory" />
        {room.retry && isHost && (
          <HostAction {...props} title="Retry Memory" op="end" />
        )}
      </>
    );
  if (room.phase === "LOBBY") return <Agenda {...props} />;
  if (!concept) return null;
  function regenerate() {
    return props.act({
      op: "problem",
      kind: "Replace",
      index: room.index,
      format,
    });
  }
  if (room.phase === "CONCEPT_INTRO" && !hasUsableProblem(concept))
    return (
      <>
        <h2>
          <MathText text={concept.name} />
        </h2>
        <p role="status">Part of this problem is missing.</p>
        {isHost ? (
          <div>
            <Button disabled={busy} onClick={regenerate}>
              Regenerate problem
            </Button>
          </div>
        ) : (
          <p className="small">
            Waiting for the host to regenerate the problem.
          </p>
        )}
      </>
    );
  return (
    <>
      {room.phase === "CONCEPT_INTRO" && (
        <div className="phase-light" aria-hidden />
      )}
      <div className="stage-top phase-heading">
        <div className="stage-bar">
          <PhaseRail room={room} />
          <div className="stage-badges">
            <span className="meta-pill">{room.plan.mode ?? "Learn"}</span>
            <span className="meta-pill">
              {concept.practice ?? "Problem"} {room.index + 1} of{" "}
              {room.plan.concepts.length}
            </span>
          </div>
        </div>
        <div className="phase-track" aria-hidden>
          {room.plan.concepts.map((_, i) => (
            <span
              key={i}
              data-step={
                i < room.index
                  ? "past"
                  : i === room.index
                    ? "current"
                    : "future"
              }
            />
          ))}
        </div>
        <h2>
          <MathText text={concept.name} />
        </h2>
      </div>
      {room.phase === "CONCEPT_INTRO" && room.plan.mode !== "Exam" && (
        <RichText text={concept.intro} />
      )}
      <RichText className="question" text={concept.question} />
      {room.phase === "CONCEPT_INTRO" && (
        <div className="stack">
          {isHost && (
            <details>
              <summary>Change problem</summary>
              <div className="group">
                <FormatPicker value={format} onChange={setFormat} />
                <div>
                  <Button
                    disabled={busy}
                    variant="secondary"
                    onClick={regenerate}
                  >
                    Regenerate problem
                  </Button>
                </div>
              </div>
            </details>
          )}
          <div>
            <HostAction {...props} title="Open private answers" />
          </div>
        </div>
      )}
      {!!concept.options?.length &&
        (room.phase !== "DIAGNOSTIC_SUBMIT" || room.answered) && (
          <div className="group">
            {room.phase === "CONCEPT_INTRO" && (
              <p className="small">
                Preview only. Choose your answer during the private step.
              </p>
            )}
            <AnswerChoices
              options={concept.options}
              value={room.personal?.answer}
              correctAnswer={room.personal?.correctAnswer}
            />
          </div>
        )}
      {room.phase === "DIAGNOSTIC_SUBMIT" && <PrivateSubmission {...props} />}
      {room.personal && <PersonalFeedback {...props} />}
      {room.phase === "PEER_EXPLAIN" && <PeerExplanation {...props} />}
      {room.phase === "COMPREHENSION_CHECK" && (
        <UnderstandingCheck {...props} />
      )}
    </>
  );
}

function HostAction({
  room,
  userId,
  act,
  title,
  op = "advance",
}: StageProps & { title: string; op?: "advance" | "end" }) {
  const { busy } = useApp();
  if (room.host !== userId)
    return <p className="small">Waiting for the host to continue.</p>;
  return (
    <Button disabled={busy} onClick={() => act({ op })}>
      {title}
      <ArrowRight size={17} />
    </Button>
  );
}

function readDraft(key: string): { answer: string; level: number | null } {
  try {
    const draft = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (
      typeof draft?.answer === "string" &&
      draft.answer.length <= textLimits.answer &&
      [null, 1, 2, 3, 4, 5].includes(draft.level)
    )
      return draft;
  } catch {
    /* Ignore unavailable or malformed tab storage. */
  }
  return { answer: "", level: null };
}

function PrivateSubmission({ room, userId, act }: StageProps) {
  const { busy } = useApp();
  const isHost = room.host === userId;
  const options = room.plan.concepts[room.index].options;
  const key = `colaminar:answer:${userId}:${room.id}:${room.index}:${room.version}`;
  const [{ answer, level }, setDraft] = useState(() => readDraft(key));
  useEffect(() => {
    try {
      if (room.answered || (!answer && !level)) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, JSON.stringify({ answer, level }));
    } catch {
      /* Storage may be disabled in private browsing. */
    }
  }, [key, answer, level, room.answered]);
  useEffect(
    () => () => {
      try {
        sessionStorage.removeItem(key);
      } catch {
        /* Storage unavailable. */
      }
    },
    [key],
  );
  return (
    <>
      {!room.answered ? (
        <>
          {options?.length ? (
            <AnswerChoices
              options={options}
              value={answer}
              onSelect={(answer) => setDraft({ answer, level })}
            />
          ) : (
            <PrivateAnswer
              value={answer}
              maxLength={textLimits.answer}
              onChange={(e) => setDraft({ answer: e.target.value, level })}
            />
          )}
          <Confidence
            value={level}
            onChange={(level) => setDraft({ answer, level })}
          />
          {answer.trim() && !level && (
            <p role="status" className="small">
              Choose your confidence to submit.
            </p>
          )}
          <div>
            <Button
              disabled={busy || !level || !answer.trim()}
              onClick={() =>
                level !== null && act({ op: "answer", level, answer })
              }
            >
              {busy ? "Saving your answer…" : "Submit privately"}
            </Button>
          </div>
        </>
      ) : (
        <p role="status">
          {room.submitted === room.members.length
            ? "All answers saved."
            : "Your answer is in. Waiting for the rest of the group."}
        </p>
      )}
      <div className="between ruled">
        <span className="small">
          {room.submitted}/{room.members.length} submitted
        </span>
        {isHost && room.submitted === room.members.length && (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => act({ op: "advance" })}
          >
            Retry review
          </Button>
        )}
      </div>
    </>
  );
}

function PeerExplanation({ room, userId, act }: StageProps) {
  const { busy, config } = useApp();
  const isHost = room.host === userId;
  const solo = room.members.length === 1;
  const speaker = room.members.find(
    (member) => member.id === room.spotlight?.explainer,
  );
  if (!room.spotlight)
    return isHost ? (
      <div>
        <Button disabled={busy} onClick={() => act({ op: "ready" })}>
          Ready for check
        </Button>
      </div>
    ) : null;
  const partnerNames = room.spotlight.partners
    .map((id) => room.members.find((m) => m.id === id)?.name)
    .filter(Boolean);

  return (
    <section
      className="spotlight-panel"
      aria-label="Peer explanation spotlight"
    >
      <div className="spotlight-head speaker-cue">
        {speaker && <ParticipantAvatar member={speaker} />}
        <div className="group">
          <h2>
            {solo
              ? "Another explanation"
              : speaker
                ? speaker.id === userId
                  ? "Your turn to explain"
                  : speaker.name + "’s turn"
                : "Work it out together"}
          </h2>
          {!!partnerNames.length && (
            <p className="small">With {partnerNames.join(", ")}</p>
          )}
        </div>
      </div>
      <div className="spotlight-cue">
        {config.ai && <Facilitator />}
        <RichText text={room.spotlight.cue} />
      </div>
      {!!room.spotlight.misconceptions.length && (
        <div className="spotlight-clarify">
          <h3>Points to clarify</h3>
          {room.spotlight.misconceptions.map((s, i) => (
            <RichText key={i} text={s} />
          ))}
        </div>
      )}
      {(isHost || speaker?.id === userId) && (
        <div>
          <Button disabled={busy} onClick={() => act({ op: "ready" })}>
            Ready for check
          </Button>
        </div>
      )}
    </section>
  );
}

function UnderstandingCheck({ room, userId, act, onPendingEdit }: CheckProps) {
  const { busy } = useApp();
  const [edit, setEdit] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<CheckIn | null>(null);
  const takeaway = edit ?? room.takeaway;
  const dirty = takeaway.trim() !== room.takeaway;

  const pending = saving || !!failed || (!!room.check && dirty);
  useEffect(() => {
    onPendingEdit(pending);
    return () => onPendingEdit(false);
  }, [pending, onPendingEdit]);

  async function save(check: CheckIn) {
    setFailed(null);
    setSaving(true);
    const ok = await act({ op: "check", check, takeaway });
    if (ok) setEdit((current) => (current === takeaway ? null : current));
    else setFailed(check);
    setSaving(false);
  }
  // Serialize writes. Edits made during a request stay queued for the next save.
  useEffect(() => {
    const check = room.check;
    if (!check || !dirty || saving || failed || busy) return;
    const timer = window.setTimeout(() => void save(check), 350);
    return () => clearTimeout(timer);
  }, [room.check, takeaway, dirty, saving, failed, busy, room.version]);

  return (
    <>
      <label className="cl-field">
        Takeaway (optional)
        <input
          className="cl-input"
          value={takeaway}
          onChange={(e) => {
            setEdit(e.target.value);
            setFailed(null);
          }}
          maxLength={textLimits.takeaway}
          placeholder="One thing you learned"
        />
      </label>
      <Comprehension value={room.check} disabled={busy} onChange={save} />
      <p className="small" role="status">
        {saving
          ? "Saving check-in… · "
          : failed
            ? "Check-in not saved · "
            : room.check
              ? dirty
                ? "Unsaved changes · "
                : "Check-in saved · "
              : ""}
        {room.checks}/{room.members.length} checked in
        {room.checks > 0 && " · " + Math.round(room.mastery * 100) + "% got it"}
      </p>
      {failed && (
        <Button onClick={() => save(failed)} disabled={busy}>
          Retry saving
        </Button>
      )}
      {!pending && <NextProblem room={room} userId={userId} act={act} />}
    </>
  );
}
