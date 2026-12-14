"use client";
import Link from "next/link";
import { ArrowRight, Plus, FileText, BookOpen, Upload, X } from "lucide-react";
import { useState, useEffect, useId } from "react";
import { Lens } from "./Lens";
import { Progress } from "./Progress";
import { FormatPicker } from "./room/Agenda";
import type { Mode, Format } from "@/lib/contracts";
import {
  Button,
  Field,
  IconButton,
  glass,
  Segmented,
} from "@/design/components";
import { specularProps } from "@/design/appearance";
import {
  ROOM_CODE,
  ROOM_CODE_LENGTH,
  MAX_PARTICIPANTS,
  MAX_AGENDA_ITEMS,
  DEFAULT_PROBLEMS,
  materialLimits,
  textLimits,
} from "@/lib/config/limits";
import type { RecordView } from "@/lib/contracts";
import { api, guest } from "./client";
import { Page, useApp } from "./shell";
import { acceptedMaterial, kindOf } from "./material/extract";
import { prepareMaterial } from "./material/prepare";

function checkUploads(files: File[]) {
  if (files.length > materialLimits.files)
    return `Choose up to ${materialLimits.files} files.`;
  for (const file of files) {
    if (!kindOf(file))
      return `${file.name} isn't a PDF, Word (.docx) or image file.`;
    if (file.size === 0) return `${file.name} is empty.`;
    if (file.size > materialLimits.fileMb * 1024 * 1024)
      return `${file.name} is larger than ${materialLimits.fileMb} MB.`;
  }
  return "";
}

export function Home() {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const codeId = useId();
  const { me } = useApp();

  return (
    <main className="home-stage">
      <section className="home-hero">
        <Lens />
        <h1>Study together.</h1>
        <p className="home-lead">
          Bring a question, compare your reasoning and teach each other. Keep
          what you learn in a shared session Memory.
        </p>
      </section>

      <section
        className={glass("clear") + " entry-console"}
        aria-label="Start or join a study room"
        {...specularProps()}
      >
        <Link className="cl-button cl-primary entry-create" href="/rooms/new">
          <Plus size={18} />
          Create a room
        </Link>

        <span className="entry-divider" aria-hidden />

        <form
          className="entry-join"
          onSubmit={(e) => {
            e.preventDefault();
            if (/[^A-Z0-9]/.test(code))
              return setError("Use only letters A–Z and numbers 0–9.");
            if (!ROOM_CODE.test(code))
              return setError("Enter all six letters or numbers.");
            location.assign("/rooms/" + code);
          }}
        >
          <div className="entry-code-field">
            <label htmlFor={codeId} className="entry-code-label">
              Room code
            </label>
            <input
              id={codeId}
              className="cl-input entry-code-input"
              placeholder="ABC123"
              autoComplete="off"
              spellCheck={false}
              value={code}
              aria-invalid={!!error}
              aria-describedby={error ? codeId + "-err" : undefined}
              onChange={(e) => {
                setCode(
                  e.target.value
                    .toUpperCase()
                    .replace(/\s/g, "")
                    .slice(0, ROOM_CODE_LENGTH),
                );
                setError("");
              }}
            />
          </div>
          <Button variant="secondary" type="submit" className="entry-join-btn">
            Join room
            <ArrowRight size={17} />
          </Button>
          {error && (
            <span id={codeId + "-err"} role="alert" className="entry-error">
              {error}
            </span>
          )}
        </form>
      </section>

      {me && !me.guest && (
        <div className="home-return">
          <Link
            className={glass("frosted") + " home-memory-link"}
            href="/memory"
            {...specularProps()}
          >
            <BookOpen size={17} />
            Your Memories
            <ArrowRight size={15} />
          </Link>
        </div>
      )}
    </main>
  );
}

export function NewRoom() {
  const { me, busy, run, fail, config } = useApp();
  const [mode, setMode] = useState<Mode>("Learn");
  const [format, setFormat] = useState<Format>("Auto");
  const [preparing, setPreparing] = useState("");
  const [memories, setMemories] = useState<RecordView[]>([]);
  const [selected, setSelected] = useState("");
  const [uploads, setUploads] = useState<File[]>([]);
  const uploadId = useId();
  const error = checkUploads(uploads);
  useEffect(() => {
    if (me && !me.guest) {
      setSelected(new URLSearchParams(location.search).get("from") ?? "");
      api<RecordView[]>("memory").then(setMemories).catch(fail);
    }
  }, [me]);

  return (
    <Page title="Create a room">
      {preparing && <Progress large label={preparing} />}
      <form
        className="stack"
        style={preparing ? { display: "none" } : undefined}
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          data.set("language", navigator.language);
          // Files stay in the browser. Only the text of matching pages is sent.
          if (error) {
            e.currentTarget.querySelector("details")?.setAttribute("open", "");
            document.getElementById(uploadId)?.focus();
            return;
          }
          void run(async () => {
            setPreparing("Building your agenda");
            try {
              if (!me) await guest(String(data.get("name")).trim());
              if (uploads.length) {
                const material = await prepareMaterial(
                  uploads,
                  String(data.get("topic")).trim(),
                  config.ocr,
                  setPreparing,
                );
                data.set("material", JSON.stringify(material));
                setPreparing("Building your agenda");
              }
              const { code } = await api<{ code: string }>("rooms", data);
              location.assign("/rooms/" + code);
            } catch (error) {
              setPreparing("");
              throw error;
            }
          });
        }}
      >
        <div className="form-section stack">
          {!me && (
            <Field
              name="name"
              label="Display name"
              placeholder="Your name"
              required
              maxLength={textLimits.displayName}
              pattern=".*\S.*"
            />
          )}
          <Field
            name="topic"
            label="What do you want to study?"
            placeholder="e.g. Conservation of angular momentum"
            required
            maxLength={textLimits.topic}
            pattern=".*\S.*"
          />
        </div>

        <div className="form-section ruled stack">
          <div className="group">
            <span className="field-title">Study mode</span>
            <div>
              <Segmented<Mode>
                label="Study mode"
                value={mode}
                options={[{ value: "Learn" }, { value: "Exam" }]}
                onChange={setMode}
              />
            </div>
            <p className="small">
              {mode === "Learn"
                ? "Explore concepts together with guided hints."
                : "Work independently. AI hints unlock after everyone submits."}
            </p>
            <input type="hidden" name="mode" value={mode} />
          </div>
          <div className="split">
            <FormatPicker value={format} onChange={setFormat} />
            <input type="hidden" name="format" value={format} />
            <Field
              label="Number of problems"
              name="problemCount"
              type="number"
              min={1}
              max={MAX_AGENDA_ITEMS}
              required
              defaultValue={DEFAULT_PROBLEMS}
            />
          </div>
        </div>

        <details className="materials-picker ruled">
          <summary>
            Add study materials{uploads.length ? ` (${uploads.length})` : ""}
          </summary>
          <div className="form-section stack">
            <label className="cl-field">
              Notes or syllabus (optional)
              <textarea
                className="cl-input"
                name="notes"
                placeholder="Paste an exercise, lecture notes or a reading list"
                maxLength={textLimits.notes}
              />
            </label>
            <div className="cl-field upload-field">
              <label htmlFor={uploadId} className="cl-private-label">
                <FileText size={16} /> Scripts and worksheets (optional)
              </label>
              <div className="upload-well">
                <Upload size={18} className="upload-icon" aria-hidden />
                <input
                  id={uploadId}
                  type="file"
                  multiple
                  className="upload-input"
                  aria-describedby={uploadId + "-help"}
                  aria-invalid={!!error}
                  accept={acceptedMaterial}
                  onChange={(e) => {
                    const picked = Array.from(e.currentTarget.files ?? []);
                    setUploads((previous) => [...previous, ...picked]);
                    e.currentTarget.value = "";
                  }}
                />
                {!!uploads.length && (
                  <div className="upload-files">
                    {uploads.map((file, i) => (
                      <span className="meta-pill" key={i}>
                        <span>{file.name}</span>
                        <IconButton
                          label={`Remove ${file.name}`}
                          variant="ghost"
                          onClick={() =>
                            setUploads((files) =>
                              files.filter((_, index) => index !== i),
                            )
                          }
                        >
                          <X size={15} />
                        </IconButton>
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <span
                id={uploadId + "-help"}
                className="small"
                role={error ? "alert" : undefined}
              >
                {error ||
                  `PDF, Word or photos, up to ${materialLimits.files} files. Only pages on your topic are used.`}
              </span>
            </div>
          </div>
        </details>

        {!!memories.length && (
          <fieldset className="choices ruled">
            <legend>Continue from past Memory</legend>
            {memories.map((m) => (
              <label key={m.id} className="choice-check">
                <input
                  type="checkbox"
                  name="memory"
                  value={m.id}
                  defaultChecked={selected === m.id}
                />
                <span>{m.summary.session_title}</span>
              </label>
            ))}
          </fieldset>
        )}

        <div className="between form-footer ruled">
          <span className="small">
            Private room, up to {MAX_PARTICIPANTS} students
          </span>
          <Button type="submit" disabled={busy}>
            {busy ? "Building agenda…" : "Create room"}
            <ArrowRight size={17} />
          </Button>
        </div>
      </form>
    </Page>
  );
}
