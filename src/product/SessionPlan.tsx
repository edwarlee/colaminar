"use client";

import { useState } from "react";
import { Field, Segmented } from "@/design/components";
import type { Format, Mode } from "@/lib/contracts";
import { DEFAULT_PROBLEMS, MAX_AGENDA_ITEMS } from "@/lib/config/limits";
import { useI18n } from "./i18n";
import "./session-plan.css";

// Only accept choices exposed by the typed controls. The server still
// validates submitted values with the room schema.
function option<T extends string>(
  labels: Record<T, string>,
  value?: string | null,
) {
  return value && Object.hasOwn(labels, value) ? (value as T) : undefined;
}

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
        onChange={(e) =>
          onChange(option(m.formats, e.currentTarget.value) ?? "Auto")
        }
      >
        {Object.entries(m.formats).map(([f, label]) => (
          <option key={f} value={f}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}

function initialCount(value?: string | null) {
  if (!value || !/^[1-9]\d*$/.test(value)) return DEFAULT_PROBLEMS;
  const count = Number(value);
  return count <= MAX_AGENDA_ITEMS ? count : DEFAULT_PROBLEMS;
}

// The landing form stands alone. In NewRoom the parent also needs the
// participant setting for its page title, submit action and invitation copy.
export function SessionPlan({
  room,
}: {
  room?: {
    params: URLSearchParams;
    solo: boolean;
    setSolo: (solo: boolean) => void;
  };
}) {
  const { m } = useI18n();
  const [localSolo, setLocalSolo] = useState(false);
  const solo = room?.solo ?? localSolo;
  const setSolo = room?.setSolo ?? setLocalSolo;
  const [mode, setMode] = useState<Mode>(
    () => option(m.modes, room?.params.get("mode")) ?? "Learn",
  );
  const [format, setFormat] = useState<Format>(
    () => option(m.formats, room?.params.get("format")) ?? "Auto",
  );

  return (
    <div className="session-plan stack">
      <div className="group">
        <span className="field-title">{m.create.whoLabel}</span>
        <div>
          <Segmented<"Group" | "Solo">
            label={m.create.whoLabel}
            value={solo ? "Solo" : "Group"}
            options={[
              { value: "Group", label: m.create.group },
              { value: "Solo", label: m.create.individual },
            ]}
            onChange={(type) => setSolo(type === "Solo")}
          />
        </div>
        <p className="small">
          {solo ? m.create.whoSoloDesc : m.create.whoGroupDesc}
        </p>
        <input type="hidden" name="solo" value={solo ? "1" : "0"} />
      </div>
      <div className="group">
        <span className="field-title">{m.create.modeLabel}</span>
        <div>
          <Segmented<Mode>
            label={m.create.modeLabel}
            value={mode}
            options={[
              { value: "Learn", label: m.modes.Learn },
              { value: "Exam", label: m.modes.Exam },
            ]}
            onChange={setMode}
          />
        </div>
        <p className="small">
          {mode === "Learn"
            ? solo
              ? m.create.modeLearnSolo
              : m.create.modeLearnGroup
            : solo
              ? m.create.modeExamSolo
              : m.create.modeExamGroup}
        </p>
        <input type="hidden" name="mode" value={mode} />
      </div>
      <div className="split">
        <FormatPicker value={format} onChange={setFormat} />
        <input type="hidden" name="format" value={format} />
        <Field
          label={m.create.problemCount}
          name="problemCount"
          type="number"
          min={1}
          max={MAX_AGENDA_ITEMS}
          required
          defaultValue={initialCount(room?.params.get("problemCount"))}
        />
      </div>
    </div>
  );
}
