import { useState } from "react";
import { ArrowRight, FileText } from "lucide-react";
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

type StageProps = {
  room: RoomView;
  userId: string;
  act: (command: StudyCommand) => Promise<void>;
};

export function StudyStage(props: StageProps) {
  const { room, userId } = props;
  const isHost = room.host === userId;
  const concept = room.plan.concepts[room.index];
  if (room.phase === "SYNTHESIZING_MEMORY" || room.phase === "COMPLETED")
    return (
      <>
        <Facilitator thinking />
        <h2>Preparing your Memory…</h2>
        {room.retry && isHost && (
          <HostAction {...props} title="Retry Memory" op="end" />
        )}
      </>
    );
  if (room.phase === "LOBBY")
    return (
      <>
        <div className="between">
          <h2>Study agenda</h2>
          {room.pdf && (
            <span className="small cl-row">
              <FileText size={18} />
              PDF included
            </span>
          )}
        </div>
        <ol className="agenda">
          {room.plan.concepts.map((item, i) => (
            <li className="ruled" key={i}>
              <span className="small">{String(i + 1).padStart(2, "0")}</span>
              <div className="group">
                <h3>
                  <MathText text={item.name} />
                </h3>
                <span className="small">{item.difficulty}</span>
              </div>
            </li>
          ))}
        </ol>
        <p>
          Invite a classmate to compare answers and take turns explaining each
          idea.
        </p>
        <div>
          <HostAction {...props} title="Start session" />
        </div>
      </>
    );
  return (
    <>
      <div className="group">
        <p className="small">
          Concept {room.index + 1} of {room.plan.concepts.length} ·{" "}
          {phaseLabels[room.phase]}
        </p>
        <h2>
          <MathText text={concept.name} />
        </h2>
      </div>
      {room.phase === "CONCEPT_INTRO" && (
        <p>
          <MathText text={concept.intro} />
        </p>
      )}
      <p className="question">
        <MathText text={concept.question} />
      </p>
      {room.phase === "CONCEPT_INTRO" && (
        <div>
          <HostAction {...props} title="Open private answers" />
        </div>
      )}
      {room.phase === "DIAGNOSTIC_SUBMIT" && <PrivateSubmission {...props} />}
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
  const [answer, setAnswer] = useState("");
  const [level, setLevel] = useState<number | null>(null);
  return (
    <>
      {!room.answered ? (
        <>
          <PrivateAnswer
            value={answer}
            maxLength={textLimits.answer}
            onChange={(e) => setAnswer(e.target.value)}
          />
          <Confidence value={level} onChange={setLevel} />
          <Button
            disabled={busy || !level || !answer.trim()}
            onClick={() =>
              level !== null && act({ op: "answer", level, answer })
            }
          >
            Submit privately
          </Button>
        </>
      ) : (
        <p role="status">
          Your answer is in. The group will move on once everyone has submitted.
        </p>
      )}
      <div className="between">
        <span className="small">
          {room.submitted}/{room.members.length} submitted
        </span>
        {isHost && (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => act({ op: "advance" })}
          >
            Start discussion now
          </Button>
        )}
      </div>
    </>
  );
}

function PeerExplanation({ room, userId, act }: StageProps) {
  const { busy, config } = useApp();
  const isHost = room.host === userId;
  const speaker = room.members.find(
    (member) => member.id === room.spotlight?.explainer,
  );
  if (!room.spotlight) return null;
  return (
    <>
      <div className="cl-row ruled">
        {speaker && <ParticipantAvatar member={speaker} />}
        <div>
          <h2>
            {speaker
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
  const [takeaway, setTakeaway] = useState("");
  const isLastConcept = room.index === room.plan.concepts.length - 1;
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
        onChange={(check) => act({ op: "check", check, takeaway })}
      />
      <p className="small" role="status">
        {room.check ? "Check-in saved · " : ""}
        {room.checks}/{room.members.length} checked in
        {room.checks > 0 && " · " + Math.round(room.mastery * 100) + "% got it"}
      </p>
      <div>
        <HostAction
          room={room}
          userId={userId}
          act={act}
          title={isLastConcept ? "Finish and generate Memory" : "Next concept"}
        />
      </div>
    </>
  );
}
