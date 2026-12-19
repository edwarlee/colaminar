import { useState } from "react";
import { Button, Dialog } from "@/design/components";
import type { Format } from "@/lib/contracts";
import { FormatPicker } from "./Agenda";
import { useApp } from "../shell";
import { useI18n } from "../i18n";
import type { StageProps } from "./StudyStage";

export function NextProblem({ room, userId, act, fixedAgenda }: StageProps) {
  const { busy } = useApp();
  const { m } = useI18n();
  const [confirm, setConfirm] = useState(false);
  const [format, setFormat] = useState<Format>("Auto");
  const solo = room.members.length === 1;
  const done = room.checks === room.members.length;
  const uncertain = room.mastery < 1;
  const last = room.index === room.plan.concepts.length - 1;
  const request = (kind: "Practice" | "Verification" | "Simpler") =>
    act({ op: "problem", kind, index: room.index, format });
  if (!done)
    return (
      <p className="small">
        {room.check ? m.nextProblem.waitingOthers : m.nextProblem.chooseCheckIn}
      </p>
    );
  if (room.host !== userId)
    return (
      <p className="small">
        {uncertain ? m.nextProblem.groupCouldUseExample : ""}
        {m.nextProblem.waitingHost}
      </p>
    );
  return (
    <section className="stack ruled">
      {uncertain && !fixedAgenda && (
        <div className="group">
          <h3>{m.nextProblem.revisitTitle}</h3>
          <p>{solo ? m.nextProblem.revisitSolo : m.nextProblem.revisitGroup}</p>
          <div>
            <Button disabled={busy} onClick={() => request("Simpler")}>
              {m.nextProblem.trySimpler}
            </Button>
          </div>
        </div>
      )}
      <div>
        <Button
          variant={uncertain ? "ghost" : "primary"}
          disabled={busy}
          onClick={() =>
            uncertain ? setConfirm(true) : act({ op: "advance" })
          }
        >
          {last ? m.nextProblem.finishMemory : m.nextProblem.nextConcept}
        </Button>
      </div>
      {!fixedAgenda && (
        <details>
          <summary>{m.nextProblem.morePractice}</summary>
          <div className="stack">
            {uncertain && (
              <div className="cl-row">
                <Button
                  disabled={busy}
                  variant="secondary"
                  onClick={() => act({ op: "revisit", method: "AI" })}
                >
                  {m.nextProblem.explainDifferently}
                </Button>
                {!solo && (
                  <Button
                    disabled={busy}
                    variant="secondary"
                    onClick={() => act({ op: "revisit", method: "Peer" })}
                  >
                    {m.nextProblem.askPartner}
                  </Button>
                )}
              </div>
            )}
            <FormatPicker value={format} onChange={setFormat} />
            <div className="group">
              <p className="small">{m.nextProblem.practiceHint}</p>
              <div>
                <Button
                  disabled={busy}
                  variant="secondary"
                  onClick={() => request("Practice")}
                >
                  {m.nextProblem.anotherProblem}
                </Button>
              </div>
            </div>
            <div className="group">
              <p className="small">{m.nextProblem.verifyHint}</p>
              <div>
                <Button
                  disabled={busy}
                  variant="secondary"
                  onClick={() => request("Verification")}
                >
                  {m.nextProblem.verifyUnderstanding}
                </Button>
              </div>
            </div>
          </div>
        </details>
      )}
      {confirm && (
        <Dialog
          title={
            last
              ? m.nextProblem.confirmFinishTitle
              : m.nextProblem.confirmMoveTitle
          }
          onDismiss={() => setConfirm(false)}
        >
          <p>{solo ? m.nextProblem.confirmSolo : m.nextProblem.confirmGroup}</p>
          <div className="cl-row">
            <Button onClick={() => setConfirm(false)}>
              {m.nextProblem.keepPracticing}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setConfirm(false);
                void act({ op: "advance", override: true });
              }}
            >
              {m.nextProblem.continueAnyway}
            </Button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
