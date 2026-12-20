import { useState } from "react";
import {
  ArrowUp,
  ArrowDown,
  ArrowRight,
  PencilLine,
  Plus,
  RefreshCw,
  Trash2,
  FileText,
} from "lucide-react";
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
import { useI18n } from "../i18n";
import { MathText, RichText } from "../math";
import type { StageProps } from "./StudyStage";

export function FormatPicker({
  value,
  onChange,
}: {
  value: Format;
  onChange: (format: Format) => void;
}) {
  const { m } = useI18n();
  return (
    <label className="cl-field">
      {m.agenda.problemFormat}
      <select
        className="cl-input"
        value={value}
        onChange={(e) => onChange(formats.parse(e.target.value))}
      >
        {formats.options.map((f) => (
          <option key={f} value={f}>
            {m.formats[f]}
          </option>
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
  const { m } = useI18n();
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
      <strong>{m.agenda.problemCount(items.length)}</strong>
      {items.map((item, i) => (
        <div key={i} className="group ruled">
          <div className="between">
            <strong>{m.agenda.conceptNum(i + 1)}</strong>
            <div className="cl-row">
              <IconButton
                label={m.agenda.moveUp(i + 1)}
                disabled={!i}
                onClick={() => move(i, i - 1)}
              >
                <ArrowUp size={17} />
              </IconButton>
              <IconButton
                label={m.agenda.moveDown(i + 1)}
                disabled={i === items.length - 1}
                onClick={() => move(i, i + 1)}
              >
                <ArrowDown size={17} />
              </IconButton>
              <IconButton
                label={m.agenda.removeConcept(i + 1)}
                disabled={items.length === 1}
                onClick={() => setItems(items.filter((_, idx) => idx !== i))}
              >
                <Trash2 size={17} />
              </IconButton>
            </div>
          </div>
          <Field
            label={m.agenda.conceptName}
            required
            pattern=".*\S.*"
            maxLength={2400}
            value={item.name}
            onChange={(e) => change(i, { name: e.target.value })}
          />
          <Field
            label={m.agenda.difficulty}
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
          <Plus size={16} /> {m.agenda.addConcept}
        </Button>
      </div>
      <div className="cl-row">
        <Button type="submit" disabled={busy}>
          {m.agenda.saveAgenda}
        </Button>
        <Button variant="ghost" disabled={busy} onClick={cancel}>
          {m.agenda.cancel}
        </Button>
      </div>
    </form>
  );
}

export function Agenda({ room, userId, act }: StageProps) {
  const { busy } = useApp();
  const { m } = useI18n();
  const host = room.host === userId;
  const prepared = room.plan.concepts.map(hasUsableProblem);
  const [editing, setEditing] = useState(false);
  return (
    <>
      <div className="stage-top">
        <div className="between">
          <h2>{m.agenda.title}</h2>
          <div className="stage-badges">
            <span className="meta-pill">
              {m.modes[room.plan.mode ?? "Learn"]}
            </span>
            {!editing && (
              <span className="meta-pill">
                {m.agenda.problemCount(room.plan.concepts.length)}
              </span>
            )}
            {room.pdf && !room.materials.length && (
              <span className="meta-pill">
                <FileText size={14} /> {m.agenda.pdfIncluded}
              </span>
            )}
          </div>
        </div>
        <p className="small">{m.agenda.preparedAsYouGo}</p>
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
            <div className="cl-row agenda-actions">
              <Button disabled={busy} onClick={() => act({ op: "advance" })}>
                {m.agenda.startSession} <ArrowRight size={16} />
              </Button>
              <Button
                disabled={busy}
                variant="secondary"
                onClick={() => setEditing(true)}
              >
                <PencilLine size={15} /> {m.agenda.editAgenda}
              </Button>
            </div>
          ) : (
            <p className="small" role="status">
              {m.agenda.waitingStart}
            </p>
          )}
          <ol className="agenda">
            {room.plan.concepts.map((item, i) => (
              <li key={i}>
                <span className="agenda-index">{i + 1}</span>
                <div className="group agenda-item-body">
                  <div className="agenda-item-info">
                    <h3>
                      <MathText text={item.name} />
                    </h3>
                    <div className="stage-badges">
                      <span className="meta-pill">{item.difficulty}</span>
                      <span className="meta-pill">
                        {m.formats[item.format ?? "Auto"]}
                      </span>
                    </div>
                  </div>
                  {host && (
                    <Button
                      variant="ghost"
                      aria-label={`${prepared[i] ? m.agenda.regenerateProblem : m.agenda.prepareProblem} ${i + 1} · ${item.name}`}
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
                      {prepared[i] && <RefreshCw size={14} />}
                      {prepared[i]
                        ? m.agenda.regenerateProblem
                        : m.agenda.prepareProblem}
                    </Button>
                  )}
                  {prepared[i] && <RichText text={item.question} />}
                  {prepared[i] && !!item.options?.length && (
                    <AnswerChoices options={item.options} />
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
  const { m } = useI18n();
  if (!files.length) return null;
  return (
    <ul className="small materials" aria-label={m.agenda.studyMaterial}>
      {files.map((file, i) => (
        <li key={i} className="cl-row">
          <FileText size={16} />
          <span>
            {file.name} ·{" "}
            {file.kind === "image"
              ? file.used
                ? m.agenda.read
                : m.agenda.notUsed
              : m.agenda.usedOf(file.used, file.total, file.kind)}
            {file.ocr ? m.agenda.ocrCount(file.ocr) : ""}
            {file.skipped ? m.agenda.skippedCount(file.skipped) : ""}
            {file.formulas ? m.agenda.formulasLeftOut : ""}
          </span>
        </li>
      ))}
    </ul>
  );
}
