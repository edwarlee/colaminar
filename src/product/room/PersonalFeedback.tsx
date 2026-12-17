import { useState } from "react";
import { Verdict } from "../Verdict";
import { LockKeyhole } from "lucide-react";
import { Button, Field } from "@/design/components";
import type { Feedback } from "@/lib/contracts";
import { textLimits } from "@/lib/config/limits";
import { MathText, RichText } from "../math";
import { Progress } from "../Progress";
import { useApp } from "../shell";
import { useI18n } from "../i18n";
import type { StageProps } from "./StudyStage";

function Result({ value }: { value: Feedback }) {
  return (
    <div className="group review-result" data-result={value.verdict}>
      <Verdict verdict={value.verdict} />
      <RichText text={value.reason} />
      <RichText className="small" text={value.hint} />
    </div>
  );
}

export function PersonalFeedback({ room, act }: StageProps) {
  const { busy } = useApp();
  const { m } = useI18n();
  const [revision, setRevision] = useState("");
  const [question, setQuestion] = useState("");
  const [pending, setPending] = useState<"revision" | "question" | null>(null);
  const own = room.personal;
  if (!own?.feedback) return null;
  const thread = own.thread ?? [];
  return (
    <section className="feedback-section feedback">
      <div className="between">
        <h3>{m.feedback.title}</h3>
        <span className="meta-pill">
          <LockKeyhole size={13} />
          {m.feedback.onlyYou}
        </span>
      </div>
      <details>
        <summary>{m.feedback.originalAnswer}</summary>
        <p>
          <MathText text={own.answer} />
        </p>
      </details>
      <Result value={own.feedback} />
      {own.revision ? (
        <div className="group ruled">
          <strong>{m.feedback.yourRevision}</strong>
          <p>
            <MathText text={own.revision.answer} />
          </p>
          <Result value={own.revision.feedback} />
        </div>
      ) : (
        room.phase === "COMPREHENSION_CHECK" && (
          <details>
            <summary>{m.feedback.reviseAnswer}</summary>
            <div className="group">
              <textarea
                className="cl-input"
                aria-label={m.feedback.revisedAnswerLabel}
                maxLength={textLimits.answer}
                value={revision}
                onChange={(e) => setRevision(e.target.value)}
              />
              <div>
                <Button
                  variant="secondary"
                  disabled={busy || !revision.trim()}
                  onClick={async () => {
                    setPending("revision");
                    try {
                      await act({ op: "revise", answer: revision });
                    } finally {
                      setPending(null);
                    }
                  }}
                >
                  {m.feedback.submitRevision}
                </Button>
              </div>
            </div>
          </details>
        )
      )}
      <details>
        <summary>{m.feedback.askFollowup}</summary>
        <div className="group">
          {thread.map((turn, i) => (
            <div className="group ruled" key={i}>
              <strong>
                <MathText text={turn.question} />
              </strong>
              <RichText text={turn.reply} />
            </div>
          ))}
          <form
            className="group"
            onSubmit={async (e) => {
              e.preventDefault();
              const text = question.trim();
              if (!text || pending) return;
              setPending("question");
              try {
                if (await act({ op: "followup", question: text }))
                  setQuestion("");
              } finally {
                setPending(null);
              }
            }}
          >
            <Field
              label={m.feedback.privateQuestion}
              name="question"
              value={question}
              readOnly={pending === "question"}
              onChange={(e) => setQuestion(e.target.value)}
              required
              maxLength={textLimits.message}
            />
            <div>
              <Button
                type="submit"
                disabled={!!pending || !question.trim()}
                loading={pending === "question"}
              >
                {pending === "question"
                  ? m.feedback.thinkingQuestion
                  : m.feedback.askPrivately}
              </Button>
            </div>
          </form>
        </div>
      </details>
      {pending && (
        <Progress
          label={
            pending === "question"
              ? m.feedback.thinkingQuestion
              : m.feedback.reviewingRevision
          }
        />
      )}
    </section>
  );
}
