import { LockKeyhole, Plus, RotateCcw } from "lucide-react";
import { Button, glass } from "@/design/components";
import { Lens } from "../Lens";
import { Verdict } from "../Verdict";
import { useI18n } from "../i18n";
import { ObservationList } from "../memory/ObservationList";
import { useDemoCopy } from "./copy";
import { coaching, performanceFor, type RecordOfStudy } from "./session";

export function Memory({
  record,
  restart,
}: {
  record: RecordOfStudy;
  restart: () => void;
}) {
  const { m } = useI18n();
  const d = useDemoCopy();
  const outcome = performanceFor(record);
  const { answer, confidence, reply, transfer } = record;
  return (
    <article className={glass("reading") + " memory-panel stack demo-memory"}>
      <header className="demo-memory-heading">
        <Lens />
        <div>
          <h1 tabIndex={-1}>{m.memory.sessionMemory}</h1>
          <p>{d.concepts}</p>
        </div>
      </header>
      <div className="memory-spread">
        <section className="memory-notes stack">
          <h2>{m.memory.yourProgress}</h2>
          <div>
            <div className="between">
              <strong>{d.drop}</strong>
              <Verdict verdict={answer === "equal" ? "Correct" : "Incorrect"} />
            </div>
            <p>{d.first[answer]}</p>
            <p className="small">{d.confidence(confidence)}</p>
          </div>
          <div>
            <div className="between">
              <strong>{d.toss}</strong>
              <Verdict
                verdict={transfer === "equal" ? "Correct" : "Incorrect"}
              />
            </div>
            <p>{d.second[transfer]}</p>
          </div>
          <div className="group ruled">
            <h2>{d.takeaway}</h2>
            <p className="demo-quote">
              {d.you} — {d.replies[coaching(record).role][reply]}
            </p>
            <p>{d.insight}</p>
          </div>
        </section>
        <aside className="memory-progress stack">
          <ObservationList
            title={m.memory.strengths}
            items={[d.strength[outcome === "neither" ? reply : outcome]]}
          />
          <ObservationList
            title={m.memory.toRevisit}
            items={[d.practice[outcome]]}
          />
          <ObservationList title={m.memory.upNext} items={[d.next[outcome]]} />
          <p className="small">
            <LockKeyhole size={14} /> {d.local}
          </p>
        </aside>
      </div>
      <footer className="demo-invite ruled">
        <h2>{d.invite}</h2>
        <p>{d.invitation}</p>
        <div className="cl-row">
          <a className="cl-button cl-primary" href="/rooms/new?demo=free-fall">
            <Plus size={18} />
            {d.create}
          </a>
          <a className="cl-button cl-secondary" href="/#join">
            {d.join}
          </a>
          <Button variant="ghost" onClick={restart}>
            <RotateCcw size={16} />
            {d.replay}
          </Button>
        </div>
      </footer>
    </article>
  );
}
