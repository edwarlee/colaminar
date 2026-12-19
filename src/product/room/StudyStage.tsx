import { useEffect, useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { AnswerChoices } from "./AnswerChoices";
import { Agenda, FormatPicker } from "./Agenda";
import { NextProblem } from "./NextProblem";
import { PersonalFeedback } from "./PersonalFeedback";
import { Progress } from "../Progress";
import { roomTiming, textLimits } from "@/lib/config/limits";
import type { CheckIn, Format, Phase, RoomView } from "@/lib/contracts";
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
import { useI18n } from "../i18n";
import { MathText, RichText } from "../math";
import { ParticipantAvatar } from "./Participants";

export type StageProps = {
  fixedAgenda?: boolean;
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
  const { m } = useI18n();
  const soloRoom = !!room.plan.solo;
  const steps = studyBeats.filter((phase) => {
    if (soloRoom && phase === "CONCEPT_INTRO" && room.phase !== phase)
      return false;
    return (
      phase !== "PEER_EXPLAIN" ||
      (!soloRoom && room.members.length > 1) ||
      room.phase === phase
    );
  });
  const activeIndex = steps.indexOf(room.phase);
  if (activeIndex < 0) return null;
  return (
    <ul className="phase-rail" aria-label={m.stage.studyProgress}>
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
            <span>
              {soloRoom && beat === "DIAGNOSTIC_SUBMIT"
                ? m.stage.answerStep
                : m.phases[beat]}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

type CheckProps = StageProps & { onPendingEdit: (pending: boolean) => void };
export function StudyStage(props: CheckProps) {
  const { room, userId } = props;
  const { m } = useI18n();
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
        <Progress large label={m.stage.creatingMemory} />
        {room.retry && isHost && (
          <HostAction {...props} title={m.stage.retryMemory} op="end" />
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
        <p role="status">{m.stage.missingProblem}</p>
        {isHost ? (
          <div>
            <Button disabled={busy} onClick={regenerate}>
              {m.stage.regenerateProblem}
            </Button>
          </div>
        ) : (
          <p className="small">{m.stage.waitingRegenerate}</p>
        )}
      </>
    );
  const kindKey = concept.practice ?? "Problem";
  return (
    <>
      {room.phase === "CONCEPT_INTRO" && (
        <div className="phase-light" aria-hidden />
      )}
      <div className="stage-top phase-heading">
        {room.plan.solo ? (
          <div className="stage-bar solo-stage-bar">
            <span className="small">
              {m.stage.problemOf(
                m.stage.problemKind[kindKey] ?? kindKey,
                room.index + 1,
                room.plan.concepts.length,
              )}
            </span>
          </div>
        ) : (
          <div className="stage-bar">
            <PhaseRail room={room} />
            <div className="stage-badges">
              <span className="meta-pill">
                {m.modes[room.plan.mode ?? "Learn"]}
              </span>
              <span className="meta-pill">
                {m.stage.problemOf(
                  m.stage.problemKind[kindKey] ?? kindKey,
                  room.index + 1,
                  room.plan.concepts.length,
                )}
              </span>
            </div>
          </div>
        )}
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
      {(room.phase === "CONCEPT_INTRO" ||
        (room.plan.solo && room.phase === "DIAGNOSTIC_SUBMIT")) &&
        room.plan.mode !== "Exam" &&
        concept.intro && <RichText text={concept.intro} />}
      <RichText className="question" text={concept.question} />
      {room.phase === "CONCEPT_INTRO" && (
        <div className="stack">
          {isHost && (
            <details>
              <summary>{m.stage.changeProblem}</summary>
              <div className="group">
                <FormatPicker value={format} onChange={setFormat} />
                <div>
                  <Button
                    disabled={busy}
                    variant="secondary"
                    onClick={regenerate}
                  >
                    {m.stage.regenerateProblem}
                  </Button>
                </div>
              </div>
            </details>
          )}
          <div>
            <HostAction {...props} title={m.stage.openPrivateAnswers} />
          </div>
        </div>
      )}
      {!!concept.options?.length &&
        (room.phase !== "DIAGNOSTIC_SUBMIT" || room.answered) && (
          <div className="group">
            {room.phase === "CONCEPT_INTRO" && (
              <p className="small">{m.stage.previewOnly}</p>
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
  const { m } = useI18n();
  if (room.host !== userId)
    return <p className="small">{m.stage.waitingHost}</p>;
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

function PrivateSubmission({ room, userId, act, fixedAgenda }: StageProps) {
  const { busy } = useApp();
  const { m } = useI18n();
  const [saving, setSaving] = useState(false);
  const isHost = room.host === userId;
  const options = room.plan.concepts[room.index].options;
  const key = fixedAgenda
    ? ""
    : `colaminar:answer:${userId}:${room.id}:${room.index}:${room.version}`;
  const [draft, setDraft] = useState<{
    answer: string;
    level: number | null;
    position?: number;
  }>(() => (key ? readDraft(key) : { answer: "", level: null }));
  // A fixed agenda translates its choices in place when the locale changes.
  const { level, position } = draft;
  const answer =
    position === undefined ? draft.answer : (options?.[position] ?? "");
  async function submit() {
    if (busy || !level || !answer.trim()) return;
    setSaving(true);
    try {
      await act({ op: "answer", level, answer });
    } finally {
      setSaving(false);
    }
  }
  useEffect(() => {
    if (!key) return;
    try {
      if (room.answered || (!answer && !level)) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, JSON.stringify({ answer, level }));
    } catch {
      /* Storage may be disabled in private browsing. */
    }
  }, [key, answer, level, room.answered]);
  useEffect(
    () => () => {
      if (!key) return;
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
              onSelect={(answer) =>
                setDraft({
                  answer,
                  level,
                  position: fixedAgenda ? options.indexOf(answer) : undefined,
                })
              }
            />
          ) : (
            <PrivateAnswer
              label={
                room.plan.solo ? m.stage.yourAnswer : m.stage.privateAnswer
              }
              hint={room.plan.solo ? "" : m.stage.privateHint}
              value={answer}
              maxLength={textLimits.answer}
              onChange={(e) => setDraft({ answer: e.target.value, level })}
            />
          )}
          <Confidence
            value={level}
            labels={{
              legend: m.stage.confidenceLegend,
              low: m.stage.unsure,
              high: m.stage.verySure,
            }}
            onChange={(level) => setDraft({ ...draft, level })}
          />
          {answer.trim() && !level && (
            <p role="status" className="small">
              {m.stage.chooseConfidence}
            </p>
          )}
          <div>
            <Button
              disabled={busy || !level || !answer.trim()}
              onClick={submit}
            >
              {saving
                ? m.stage.savingAnswer
                : room.plan.solo
                  ? m.stage.submitAnswer
                  : m.stage.submitPrivately}
            </Button>
          </div>
        </>
      ) : (
        <p role="status">
          {room.submitted === room.members.length
            ? m.stage.allAnswersSaved
            : m.stage.waitingGroupAnswers}
        </p>
      )}
      {(!room.plan.solo ||
        (isHost && room.submitted === room.members.length)) && (
        <div className="between ruled">
          {!room.plan.solo && (
            <span className="small">
              {m.stage.submittedCount(room.submitted, room.members.length)}
            </span>
          )}
          {isHost && room.submitted === room.members.length && (
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => act({ op: "advance" })}
            >
              {m.stage.retryReview}
            </Button>
          )}
        </div>
      )}
    </>
  );
}

function PeerExplanation({ room, userId, act }: StageProps) {
  const { busy, config } = useApp();
  const { m } = useI18n();
  const isHost = room.host === userId;
  const solo = room.members.length === 1;
  const speaker = room.members.find(
    (member) => member.id === room.spotlight?.explainer,
  );
  if (!room.spotlight)
    return isHost ? (
      <div>
        <Button disabled={busy} onClick={() => act({ op: "ready" })}>
          {m.stage.readyForCheck}
        </Button>
      </div>
    ) : null;
  const partnerNames = room.spotlight.partners
    .map((id) => room.members.find((member) => member.id === id)?.name)
    .filter(Boolean);

  return (
    <section className="spotlight-panel" aria-label={m.stage.spotlightLabel}>
      <div className="spotlight-head speaker-cue">
        {speaker && <ParticipantAvatar member={speaker} />}
        <div className="group">
          <h2>
            {solo
              ? m.stage.anotherExplanation
              : speaker
                ? speaker.id === userId
                  ? m.stage.yourTurnExplain
                  : m.stage.othersTurnExplain(speaker.name)
                : m.stage.workTogether}
          </h2>
          {!!partnerNames.length && (
            <p className="small">
              {m.stage.withPartners(partnerNames.join(", "))}
            </p>
          )}
        </div>
      </div>
      <div className="spotlight-cue">
        {config.ai && <Facilitator label={m.chat.aiFacilitator} />}
        <RichText text={room.spotlight.cue} />
      </div>
      {!!room.spotlight.misconceptions.length && (
        <div className="spotlight-clarify">
          <h3>{m.stage.pointsToClarify}</h3>
          {room.spotlight.misconceptions.map((s, i) => (
            <RichText key={i} text={s} />
          ))}
        </div>
      )}
      {(isHost || speaker?.id === userId) && (
        <div>
          <Button disabled={busy} onClick={() => act({ op: "ready" })}>
            {m.stage.readyForCheck}
          </Button>
        </div>
      )}
    </section>
  );
}

function UnderstandingCheck({
  room,
  userId,
  act,
  onPendingEdit,
  fixedAgenda,
}: CheckProps) {
  const { busy } = useApp();
  const { m } = useI18n();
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
        {m.stage.takeawayLabel}
        <input
          className="cl-input"
          value={takeaway}
          onChange={(e) => {
            setEdit(e.target.value);
            setFailed(null);
          }}
          maxLength={textLimits.takeaway}
          placeholder={m.stage.takeawayPlaceholder}
        />
      </label>
      <Comprehension
        value={room.check}
        disabled={busy}
        labels={{ group: m.stage.understandingLabel, choices: m.checkIns }}
        onChange={save}
      />
      <p className="small" role="status">
        {saving
          ? m.stage.savingCheckIn
          : failed
            ? m.stage.checkInNotSaved
            : room.check
              ? dirty
                ? m.stage.unsavedChanges
                : m.stage.checkInSaved
              : ""}
        {!room.plan.solo && (
          <>
            {(saving || failed || room.check) && " · "}
            {m.stage.checkedInCount(room.checks, room.members.length)}
            {room.checks > 0 &&
              " · " + m.stage.choseGotIt(Math.round(room.mastery * 100) + "%")}
          </>
        )}
      </p>
      {failed && (
        <Button onClick={() => save(failed)} disabled={busy}>
          {m.stage.retrySaving}
        </Button>
      )}
      {!pending && (
        <NextProblem
          room={room}
          userId={userId}
          act={act}
          fixedAgenda={fixedAgenda}
        />
      )}
    </>
  );
}
