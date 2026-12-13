import { AnswerChoices } from "./AnswerChoices";
import { useState } from "react";
import { Agenda, FormatPicker } from "./Agenda";
import { NextProblem } from "./NextProblem";
import { PersonalFeedback } from "./PersonalFeedback";
import { Progress } from "../Progress";
import { roomTiming } from "@/lib/config/limits";
import type { Format } from "@/lib/contracts";
import { hasUsableProblem } from "@/lib/math";
import {
  ArrowRight,
  BookOpen,
  LockKeyhole,
  MessagesSquare,
  ListChecks,
} from "lucide-react";
import {
  Button,
  Confidence,
  Comprehension,
  Facilitator,
  PrivateAnswer,
} from "@/design/components";
import { phaseLabels, type RoomView } from "@/lib/contracts";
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
          <Button disabled={busy} onClick={regenerate}>
            Regenerate problem
          </Button>
        ) : (
          <p className="small">
            Waiting for the host to regenerate the problem.
          </p>
        )}
      </>
    );
  const PhaseIcon = {
    CONCEPT_INTRO: BookOpen,
    DIAGNOSTIC_SUBMIT: LockKeyhole,
    PEER_EXPLAIN: MessagesSquare,
    COMPREHENSION_CHECK: ListChecks,
  }[room.phase];
  return (
    <>
      {room.phase === "CONCEPT_INTRO" && <div className="phase-light" aria-hidden />}
      <div className="group phase-heading">
        <p className="small between">
          <span>
            {room.plan.mode ?? "Learn"} · {concept.practice ?? "Problem"}{" "}
            {room.index + 1} of {room.plan.concepts.length}
          </span>
          <span className="phase-label">
            <PhaseIcon size={16} aria-hidden />
            {phaseLabels[room.phase]}
          </span>
        </p>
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
        <p>
          <MathText text={concept.intro} />
        </p>
      )}
      <p className="question">
        <MathText text={concept.question} />
      </p>
      {!!concept.options?.length &&
        (room.phase !== "DIAGNOSTIC_SUBMIT" || room.answered) && (
          <AnswerChoices options={concept.options} />
        )}
      {room.phase === "CONCEPT_INTRO" && (
        <div className="group">
          {isHost && (
            <details>
              <summary>Change problem</summary>
              <div className="group">
                <FormatPicker value={format} onChange={setFormat} />
                <Button
                  disabled={busy}
                  variant="secondary"
                  onClick={regenerate}
                >
                  Regenerate problem
                </Button>
              </div>
            </details>
          )}
          <HostAction {...props} title="Open private answers" />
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
      <ArrowRight size={18} />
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
            <AnswerChoices
              options={options}
              value={answer}
              onSelect={setAnswer}
            />
          ) : (
            <PrivateAnswer
              value={answer}
              maxLength={textLimits.answer}
              onChange={(e) => setAnswer(e.target.value)}
            />
          )}
          <Confidence value={level} onChange={setLevel} />
          <Button
            disabled={busy || !level || !answer.trim()}
            onClick={() =>
              level !== null && act({ op: "answer", level, answer })
            }
          >
            {busy ? "Saving your answer…" : "Submit privately"}
          </Button>
        </>
      ) : (
        <p role="status">
          {room.submitted === room.members.length
            ? "All answers saved."
            : "Your answer is in. Waiting for the rest of the group."}
        </p>
      )}
      <div className="between">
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
  return (
    <>
      <div className="cl-row ruled speaker-cue">
        {speaker && <ParticipantAvatar member={speaker} />}
        <div>
          <h2>
            {solo
              ? "Another explanation"
              : speaker
                ? speaker.id === userId
                  ? "Your turn to explain"
                  : speaker.name + "’s turn"
                : "Work it out together"}
          </h2>
          <p className="small">
            {room.spotlight.partners
              .map((id) => room.members.find((m) => m.id === id)?.name)
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </div>
      {config.ai && <Facilitator />}
      <p>
        <MathText text={room.spotlight.cue} />
      </p>
      {!!room.spotlight.misconceptions.length && (
        <div className="group">
          <h3>Points to clarify</h3>
          {room.spotlight.misconceptions.map((s, i) => (
            <p key={i}>
              <MathText text={s} />
            </p>
          ))}
        </div>
      )}
      <div>
        {(isHost || speaker?.id === userId) && (
          <Button disabled={busy} onClick={() => act({ op: "ready" })}>
            Ready for check
          </Button>
        )}
      </div>
    </>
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
