import { useState } from "react";
import { Button, Dialog } from "@/design/components";
import type { Format } from "@/lib/contracts";
import { FormatPicker } from "./Agenda";
import { useApp } from "../shell";
import type { StageProps } from "./StudyStage";

export function NextProblem({ room, userId, act }: StageProps) {
  const { busy } = useApp();
  const [confirm, setConfirm] = useState(false);
  const [format, setFormat] = useState<Format>("Auto");
  const solo = room.members.length === 1;
  const done = room.checks === room.members.length;
  const uncertain = room.mastery < 1;
  const last = room.index === room.plan.concepts.length - 1;
  const request = (kind: "Practice" | "Verification" | "Simpler") =>
    act({ op: "problem", kind, index: room.index, format });
  if (!done) return <p className="small">Waiting for everyone to check in.</p>;
  if (room.host !== userId)
    return (
      <p className="small">
        {uncertain ? "The group could use another example. " : ""}Waiting for
        the host to continue.
      </p>
    );
  return (
    <section className="stack ruled">
      {uncertain && (
        <div className="group">
          <h3>Let’s revisit this concept</h3>
          <p>
            {solo
              ? "Try a different explanation or another example before moving on."
              : "The group still has questions. Try a different approach before moving on."}
          </p>
          <div className="cl-row">
            <Button disabled={busy} onClick={() => request("Simpler")}>
              Try a simpler problem
            </Button>
            <Button
              disabled={busy}
              variant="secondary"
              onClick={() => act({ op: "revisit", method: "AI" })}
            >
              Explain differently
            </Button>
            {!solo && (
              <Button
                disabled={busy}
                variant="secondary"
                onClick={() => act({ op: "revisit", method: "Peer" })}
              >
                Ask a partner
              </Button>
            )}
          </div>
        </div>
      )}
      <div className="group">
        <FormatPicker value={format} onChange={setFormat} />
        <div className="cl-row">
          <Button
            disabled={busy}
            variant="secondary"
            onClick={() => request("Practice")}
          >
            Another problem
          </Button>
          <Button
            disabled={busy}
            variant="secondary"
            onClick={() => request("Verification")}
          >
            Verify understanding
          </Button>
        </div>
      </div>
      <div>
        <Button
          variant={uncertain ? "ghost" : "primary"}
          disabled={busy}
          onClick={() =>
            uncertain ? setConfirm(true) : act({ op: "advance" })
          }
        >
          {last ? "Finish and generate Memory" : "Next concept"}
        </Button>
      </div>
      {confirm && (
        <Dialog
          title={
            last
              ? "Finish with open questions?"
              : "Move on with open questions?"
          }
          onDismiss={() => setConfirm(false)}
        >
          <p>
            {solo
              ? "You can stay on this concept and practice before moving on."
              : "Someone still needs help. You can stay on this concept and practice together."}
          </p>
          <div className="cl-row">
            <Button onClick={() => setConfirm(false)}>Keep practicing</Button>
            <Button
              variant="secondary"
              onClick={() => {
                setConfirm(false);
                void act({ op: "advance", override: true });
              }}
            >
              Continue anyway
            </Button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
