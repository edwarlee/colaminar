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
  const [pending, setPending] = useState("");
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
                    setPending(m.feedback.reviewingRevision);
                    try {
                      await act({ op: "revise", answer: revision });
                    } finally {
                      setPending("");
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
            key={thread.length}
            onSubmit={async (e) => {
              e.preventDefault();
              const question = String(
                new FormData(e.currentTarget).get("question") ?? "",
              ).trim();
              if (!question) return;
              setPending(m.feedback.thinkingQuestion);
              try {
                await act({ op: "followup", question });
              } finally {
                setPending("");
              }
            }}
          >
            <Field
              label={m.feedback.privateQuestion}
              name="question"
              required
              pattern=".*\S.*"
              maxLength={textLimits.message}
            />
            <div>
              <Button
                type="submit"
                variant="secondary"
                disabled={busy}
                loading={pending === m.feedback.thinkingQuestion}
              >
                {m.feedback.askPrivately}
              </Button>
            </div>
          </form>
        </div>
      </details>
      {pending && <Progress label={pending} />}
    </section>
  );
}
