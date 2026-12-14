import { useState } from "react";
import { ArrowUp, ArrowDown, Trash2, FileText } from "lucide-react";
import { AnswerChoices } from "./AnswerChoices";
import { MAX_AGENDA_ITEMS } from "@/lib/config/limits";
import { Button, Field, IconButton } from "@/design/components";
import {
  formats,
  type Format,
  type Plan,
  type RoomView,
} from "@/lib/contracts";
import { hasUsableProblem } from "@/lib/math";
import { useApp } from "../shell";
import { MathText } from "../math";
import type { StageProps } from "./StudyStage";

export function FormatPicker({
  value,
  onChange,
}: {
  value: Format;
  onChange: (format: Format) => void;
}) {
  return (
    <label className="cl-field">
      Problem format
      <select
        className="cl-input"
        value={value}
        onChange={(e) => onChange(formats.parse(e.target.value))}
      >
        {formats.options.map((f) => (
          <option key={f}>{f}</option>
        ))}
      </select>
    </label>
  );
}

function EditAgenda({
  plan,
  busy,
  save,
  cancel,
}: {
  plan: Plan;
  busy: boolean;
  save: (items: Plan["concepts"]) => Promise<void>;
  cancel: () => void;
}) {
  const [items, setItems] = useState(plan.concepts);
  function change(index: number, patch: Partial<Plan["concepts"][number]>) {
    setItems(
      items.map((item, i) => (index === i ? { ...item, ...patch } : item)),
    );
  }
  function move(from: number, to: number) {
    const copy = [...items];
    copy.splice(to, 0, ...copy.splice(from, 1));
    setItems(copy);
  }
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        void save(items);
      }}
    >
      <strong>
        {items.length} {items.length === 1 ? "problem" : "problems"}
      </strong>
      {items.map((item, i) => (
        <div key={i} className="group ruled">
          <div className="between">
            <strong>Concept {i + 1}</strong>
            <div className="cl-row">
              <IconButton
                label={"Move concept " + (i + 1) + " up"}
                disabled={!i}
                onClick={() => move(i, i - 1)}
              >
                <ArrowUp size={17} />
              </IconButton>
              <IconButton
                label={"Move concept " + (i + 1) + " down"}
                disabled={i === items.length - 1}
                onClick={() => move(i, i + 1)}
              >
                <ArrowDown size={17} />
              </IconButton>
              <IconButton
                label={"Remove concept " + (i + 1)}
                disabled={items.length === 1}
                onClick={() => setItems(items.filter((_, idx) => idx !== i))}
              >
                <Trash2 size={17} />
              </IconButton>
            </div>
          </div>
          <Field
            label="Concept name"
            required
            pattern=".*\S.*"
            maxLength={2400}
            value={item.name}
            onChange={(e) => change(i, { name: e.target.value })}
          />
          <Field
            label="Difficulty"
            required
            pattern=".*\S.*"
            maxLength={2400}
            value={item.difficulty}
            onChange={(e) => change(i, { difficulty: e.target.value })}
          />
          <FormatPicker
            value={item.format ?? "Auto"}
            onChange={(format) => change(i, { format })}
          />
        </div>
      ))}
      <div>
        <Button
          variant="secondary"
          disabled={items.length >= MAX_AGENDA_ITEMS}
          onClick={() =>
            setItems([
              ...items,
              {
                name: "",
                difficulty: "intermediate",
                format: "Auto",
                intro: "",
                question: "",
              },
            ])
          }
        >
          Add concept
        </Button>
      </div>
      <div className="cl-row">
        <Button type="submit" disabled={busy}>
          Save agenda
        </Button>
        <Button variant="ghost" disabled={busy} onClick={cancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

export function Agenda({ room, userId, act }: StageProps) {
  const { busy } = useApp();
  const host = room.host === userId;
  const prepared = room.plan.concepts.map(hasUsableProblem);
  const [editing, setEditing] = useState(false);
  return (
    <>
      <div className="stage-top">
        <div className="between">
          <h2>Study agenda</h2>
          <div className="stage-badges">
            <span className="meta-pill">{room.plan.mode ?? "Learn"}</span>
            {!editing && (
              <span className="meta-pill">
                {room.plan.concepts.length}{" "}
                {room.plan.concepts.length === 1 ? "problem" : "problems"}
              </span>
            )}
            {room.pdf && !room.materials.length && (
              <span className="meta-pill">
                <FileText size={14} /> PDF included
              </span>
            )}
          </div>
        </div>
        <p className="small">Problems are prepared as you go.</p>
      </div>
      <Materials files={room.materials} />
      {editing && host ? (
        <EditAgenda
          plan={room.plan}
          busy={busy}
          cancel={() => setEditing(false)}
          save={async (items) => {
            if (await act({ op: "agenda", items })) setEditing(false);
          }}
        />
      ) : (
        <>
          {host ? (
            <div className="cl-row ruled">
              <Button disabled={busy} onClick={() => act({ op: "advance" })}>
                Start session
              </Button>
              <Button
                disabled={busy}
                variant="secondary"
                onClick={() => setEditing(true)}
              >
                Edit agenda
              </Button>
            </div>
          ) : (
            <p className="small ruled">Waiting for the host to start.</p>
          )}
          <ol className="agenda">
            {room.plan.concepts.map((item, i) => (
              <li key={i}>
                <span className="agenda-index">{i + 1}</span>
                <div className="group agenda-item-body">
                  <h3>
                    <MathText text={item.name} />
                  </h3>
                  <div className="stage-badges">
                    <span className="meta-pill">{item.difficulty}</span>
                    <span className="meta-pill">{item.format ?? "Auto"}</span>
                  </div>
                  {prepared[i] && (
                    <p>
                      <MathText text={item.question} />
                    </p>
                  )}
                  {prepared[i] && !!item.options?.length && (
                    <AnswerChoices options={item.options} />
                  )}
                  {host && (
                    <div>
                      <Button
                        variant="ghost"
                        aria-label={`${prepared[i] ? "Regenerate" : "Prepare"} problem ${i + 1} · ${item.name}`}
                        disabled={busy}
                        onClick={() =>
                          act({
                            op: "problem",
                            kind: "Replace",
                            index: i,
                            format: item.format ?? "Auto",
                          })
                        }
                      >
                        {prepared[i] ? "Regenerate problem" : "Prepare problem"}
                      </Button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
    </>
  );
}

// Shows which uploaded pages informed the agenda. The text itself stays on the server.
function Materials({ files }: { files: RoomView["materials"] }) {
  if (!files.length) return null;
  return (
    <ul className="small materials" aria-label="Study material">
      {files.map((file, i) => (
        <li key={i} className="cl-row">
          <FileText size={16} />
          <span>
            {file.name} ·{" "}
            {file.kind === "image"
              ? file.used
                ? "read"
                : "not used"
              : `${file.used} of ${file.total} ${file.kind === "pdf" ? "pages" : "sections"} used`}
            {file.ocr ? ` · ${file.ocr} read from images` : ""}
            {file.skipped
              ? ` · ${file.skipped} unreadable ${file.skipped === 1 ? "page" : "pages"} left out`
              : ""}
            {file.formulas ? " · Word equations left out" : ""}
          </span>
        </li>
      ))}
    </ul>
  );
}
