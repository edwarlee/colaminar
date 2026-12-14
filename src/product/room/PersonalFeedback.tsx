import { useState } from "react";
import {
  Check,
  PencilLine,
  RefreshCw,
  CircleDashed,
  LockKeyhole,
} from "lucide-react";
import { Button, Field } from "@/design/components";
import type { Feedback } from "@/lib/contracts";
import { textLimits } from "@/lib/config/limits";
import { MathText } from "../math";
import { Progress } from "../Progress";
import { useApp } from "../shell";
import type { StageProps } from "./StudyStage";

function Result({ value }: { value: Feedback }) {
  const Mark = {
    Correct: Check,
    Incorrect: RefreshCw,
    "Partially correct": CircleDashed,
    "Self-review": PencilLine,
  }[value.verdict];
  return (
    <div className="group">
      <strong
        className="feedback-verdict verdict"
        data-correct={value.verdict === "Correct"}
      >
        <Mark aria-hidden size={17} />
        {value.verdict}
      </strong>
      <p>
        <MathText text={value.reason} />
      </p>
      <p className="small">
        <MathText text={value.hint} />
      </p>
    </div>
  );
}

export function PersonalFeedback({ room, act }: StageProps) {
  const { busy } = useApp();
  const [revision, setRevision] = useState("");
  const [pending, setPending] = useState("");
  const own = room.personal;
  if (!own?.feedback) return null;
  const thread = own.thread ?? [];
  return (
    <section className="feedback-section feedback">
      <div className="between">
        <h3>Your feedback</h3>
        <span className="meta-pill">
          <LockKeyhole size={13} />
          Only visible to you
        </span>
      </div>
      <details>
        <summary>Your original answer</summary>
        <p>
          <MathText text={own.answer} />
        </p>
      </details>
      <Result value={own.feedback} />
      {own.revision ? (
        <div className="group ruled">
          <strong>Your revision</strong>
          <p>
            <MathText text={own.revision.answer} />
          </p>
          <Result value={own.revision.feedback} />
        </div>
      ) : (
        room.phase === "COMPREHENSION_CHECK" && (
          <details>
            <summary>Revise your answer</summary>
            <div className="group">
              <textarea
                className="cl-input"
                aria-label="Revised answer"
                maxLength={textLimits.answer}
                value={revision}
                onChange={(e) => setRevision(e.target.value)}
              />
              <div>
                <Button
                  variant="secondary"
                  disabled={busy || !revision.trim()}
                  onClick={async () => {
                    setPending("Reviewing your revision");
                    try {
                      await act({ op: "revise", answer: revision });
                    } finally {
                      setPending("");
                    }
                  }}
                >
                  Submit revision
                </Button>
              </div>
            </div>
          </details>
        )
      )}
      <details>
        <summary>Ask a private follow-up</summary>
        <div className="group">
          {thread.map((turn, i) => (
            <div className="group ruled" key={i}>
              <strong>
                <MathText text={turn.question} />
              </strong>
              <p>
                <MathText text={turn.reply} />
              </p>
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
              setPending("Thinking about your question");
              try {
                await act({ op: "followup", question });
              } finally {
                setPending("");
              }
            }}
          >
            <Field
              label="Private question"
              name="question"
              required
              pattern=".*\S.*"
              maxLength={textLimits.message}
            />
            <div>
              <Button type="submit" variant="secondary" disabled={busy}>
                Ask privately
              </Button>
            </div>
          </form>
        </div>
      </details>
      {pending && <Progress label={pending} />}
    </section>
  );
}
