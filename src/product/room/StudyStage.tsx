import { useState } from "react";
import { Agenda, FormatPicker } from "./Agenda";
import { NextProblem } from "./NextProblem";
import { PersonalFeedback } from "./PersonalFeedback";
import { Progress } from "../Progress";
import { roomTiming } from "@/lib/config/limits";
import type { Format, Phase } from "@/lib/contracts";
import { hasUsableProblem } from "@/lib/math";
import { ArrowRight, Check } from "lucide-react";
import {
  Button,
  Confidence,
  Comprehension,
  Facilitator,
  PrivateAnswer,
} from "@/design/components";
import type { RoomView } from "@/lib/contracts";
import { textLimits } from "@/lib/config/limits";
import type { StudyCommand } from "@/lib/room-commands";
import { useApp } from "../shell";
import { MathText } from "../math";
import { ParticipantAvatar } from "./Participants";

export type StageProps = {
  room: RoomView;
  userId: string;
  act: (command: StudyCommand) => Promise<boolean>;
};

const studyBeats: readonly { phase: Phase; label: string }[] = [
  { phase: "CONCEPT_INTRO", label: "Concept" },
  { phase: "DIAGNOSTIC_SUBMIT", label: "Private" },
  { phase: "PEER_EXPLAIN", label: "Explain" },
  { phase: "COMPREHENSION_CHECK", label: "Check-in" },
];

function PhaseRail({ current }: { current: Phase }) {
  const activeIndex = studyBeats.findIndex((b) => b.phase === current);
  if (activeIndex < 0) return null;
  return (
    <ul className="phase-rail" aria-label="Study loop progress">
      {studyBeats.map((beat, index) => {
        const state =
          index < activeIndex
            ? "done"
            : index === activeIndex
              ? "active"
              : "upcoming";
        return (
          <li
            key={beat.phase}
            className="phase-step"
            data-state={state}
            aria-current={state === "active" ? "step" : undefined}
          >
            <span className="phase-step-num" aria-hidden>
              {state === "done" ? <Check size={11} /> : index + 1}
            </span>
            <span>{beat.label}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function StudyStage(props: StageProps) {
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
      <div className="stage-top">
        <div className="stage-bar">
          <PhaseRail current={room.phase} />
          <div className="stage-badges">
            <span className="meta-pill">{room.plan.mode ?? "Learn"}</span>
            <span className="meta-pill">
              {concept.practice ?? "Problem"} {room.index + 1} of{" "}
              {room.plan.concepts.length}
            </span>
          </div>
        </div>
        <h2>
          <MathText text={concept.name} />
        </h2>
      </div>
      {room.phase === "CONCEPT_INTRO" && room.plan.mode !== "Exam" && (
        <p>
          <MathText text={concept.intro} />
        </p>
      )}
      <p className="question">
        <MathText text={concept.question} />
      </p>
      {!!concept.options?.length &&
        (room.phase !== "DIAGNOSTIC_SUBMIT" || room.answered) && (
          <ol>
            {concept.options.map((o, i) => (
              <li key={i}>
                <MathText text={o} />
              </li>
            ))}
          </ol>
        )}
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

function PrivateSubmission({ room, userId, act }: StageProps) {
  const { busy } = useApp();
  const isHost = room.host === userId;
  const options = room.plan.concepts[room.index].options;
  const [answer, setAnswer] = useState("");
  const [level, setLevel] = useState<number | null>(null);
  return (
    <>
      {!room.answered ? (
        <>
          {options?.length ? (
            <fieldset className="choices">
              <legend>Choose one answer</legend>
              {options.map((option, i) => (
                <label key={i}>
                  <input
                    type="radio"
                    name="choice"
                    checked={answer === option}
                    onChange={() => setAnswer(option)}
                  />
                  <span>
                    <MathText text={option} />
                  </span>
                </label>
              ))}
            </fieldset>
          ) : (
            <PrivateAnswer
              value={answer}
              maxLength={textLimits.answer}
              onChange={(e) => setAnswer(e.target.value)}
            />
          )}
          <Confidence value={level} onChange={setLevel} />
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
    <section className="spotlight-panel" aria-label="Peer explanation spotlight">
      <div className="spotlight-head">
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
        <p>
          <MathText text={room.spotlight.cue} />
        </p>
      </div>
      {!!room.spotlight.misconceptions.length && (
        <div className="spotlight-clarify">
          <h3>Points to clarify</h3>
          {room.spotlight.misconceptions.map((s, i) => (
            <p key={i}>
              <MathText text={s} />
            </p>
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

function UnderstandingCheck({ room, userId, act }: StageProps) {
  const { busy } = useApp();
  const [takeaway, setTakeaway] = useState("");

  return (
    <>
      <label className="cl-field">
        Takeaway (optional)
        <input
          className="cl-input"
          value={takeaway}
          onChange={(e) => setTakeaway(e.target.value)}
          maxLength={textLimits.takeaway}
          placeholder="One thing you learned"
        />
      </label>
      <Comprehension
        value={room.check}
        disabled={busy}
        onChange={(check) => act({ op: "check", check, takeaway })}
      />
      <p className="small" role="status">
        {room.check ? "Check-in saved · " : ""}
        {room.checks}/{room.members.length} checked in
        {room.checks > 0 && " · " + Math.round(room.mastery * 100) + "% got it"}
      </p>
      <NextProblem room={room} userId={userId} act={act} />
    </>
  );
}
