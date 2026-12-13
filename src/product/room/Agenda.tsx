import { useState } from "react";
import { ArrowUp, ArrowDown, Trash2, FileText } from "lucide-react";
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
  save: (items: Plan["concepts"], minutes: number) => Promise<void>;
  cancel: () => void;
}) {
  const [items, setItems] = useState(plan.concepts);
  const [minutes, setMinutes] = useState(plan.minutes ?? 30);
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
        void save(items, minutes);
      }}
    >
      <Field
        label="Session length (minutes)"
        type="number"
        min={5}
        max={240}
        required
        value={minutes || ""}
        onChange={(e) => setMinutes(Number(e.target.value))}
      />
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
                <ArrowUp size={18} />
              </IconButton>
              <IconButton
                label={"Move concept " + (i + 1) + " down"}
                disabled={i === items.length - 1}
                onClick={() => move(i, i + 1)}
              >
                <ArrowDown size={18} />
              </IconButton>
              <IconButton
                label={"Remove concept " + (i + 1)}
                disabled={items.length === 1}
                onClick={() => setItems(items.filter((_, idx) => idx !== i))}
              >
                <Trash2 size={18} />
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
      <Button
        variant="secondary"
        disabled={items.length >= 12}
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
      <div className="between">
        <h2>Study agenda</h2>
        {room.pdf && !room.materials.length && (
          <span className="small cl-row">
            <FileText size={18} /> PDF included
          </span>
        )}
      </div>
      <p className="small">
        {room.plan.mode ?? "Learn"} · {room.plan.minutes ?? 30} min · Problems
        are prepared as you go.
      </p>
      <Materials files={room.materials} />
      {editing && host ? (
        <EditAgenda
          plan={room.plan}
          busy={busy}
          cancel={() => setEditing(false)}
          save={async (items, minutes) => {
            if (await act({ op: "agenda", items, minutes })) setEditing(false);
          }}
        />
      ) : (
        <>
          <ol className="agenda">
            {room.plan.concepts.map((item, i) => (
              <li className="ruled" key={i}>
                <span className="small">{String(i + 1).padStart(2, "0")}</span>
                <div className="group">
                  <h3>
                    <MathText text={item.name} />
                  </h3>
                  <span className="small">
                    {item.difficulty} · {item.format ?? "Auto"}
                  </span>
                  {prepared[i] && (
                    <p>
                      <MathText text={item.question} />
                    </p>
                  )}
                  {prepared[i] && !!item.options?.length && (
                    <ol>
                      {item.options.map((o, i) => (
                        <li key={i}>
                          <MathText text={o} />
                        </li>
                      ))}
                    </ol>
                  )}
                  {host && (
                    <div>
                      <Button
                        variant="ghost"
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
          {host ? (
            <div className="cl-row">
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
            <p className="small">Waiting for the host to start.</p>
          )}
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
