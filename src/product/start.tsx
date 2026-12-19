"use client";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  BookOpen,
  FileText,
  Play,
  Plus,
  Upload,
  X,
} from "lucide-react";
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
import { AgeConfirm } from "./legal";
import type { RecordView } from "@/lib/contracts";
import { api, guest } from "./client";
import { Page, useApp } from "./shell";
import { useI18n } from "./i18n";
import type { Messages } from "@/lib/i18n";
import { acceptedMaterial, kindOf } from "./material/extract";
import { prepareMaterial } from "./material/prepare";

function checkUploads(files: File[], c: Messages["create"]) {
  if (files.length > materialLimits.files)
    return c.errMaxFiles(materialLimits.files);
  for (const file of files) {
    if (!kindOf(file)) return c.errFileType(file.name);
    if (file.size === 0) return c.errFileEmpty(file.name);
    if (file.size > materialLimits.fileMb * 1024 * 1024)
      return c.errFileSize(file.name, materialLimits.fileMb);
  }
  return "";
}

export function Home() {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const codeId = "join";
  const { me } = useApp();
  const { m } = useI18n();

  // Shell mounts the form after the browser has tried to follow the fragment.
  useEffect(() => {
    if (location.hash === "#join") document.getElementById(codeId)?.focus();
  }, []);

  return (
    <main className="home-stage">
      <section className="home-hero">
        <Lens />
        <h1>{m.home.heading}</h1>
        <p className="home-lead">{m.home.lead}</p>
        <Link
          href="/demo"
          className={glass("frosted") + " cl-button home-demo"}
          aria-describedby="demo-duration"
          {...specularProps()}
        >
          <Play size={16} fill="currentColor" aria-hidden />
          <span>{m.home.tryDemo}</span>
          <small id="demo-duration" aria-hidden>{m.home.demoDuration}</small>
        </Link>
      </section>

      <section
        className={glass("clear") + " entry-console"}
        aria-label={m.home.consoleLabel}
        {...specularProps()}
      >
        <Link className="cl-button cl-primary entry-create" href="/rooms/new">
          <Plus size={18} />
          {m.home.createRoom}
        </Link>

        <span className="entry-divider" aria-hidden />

        <form
          className="entry-join"
          onSubmit={(e) => {
            e.preventDefault();
            if (/[^A-Z0-9]/.test(code)) return setError(m.home.errChars);
            if (!ROOM_CODE.test(code)) return setError(m.home.errLength);
            location.assign("/rooms/" + code);
          }}
        >
          <div className="entry-code-field">
            <label htmlFor={codeId} className="entry-code-label">
              {m.home.roomCode}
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
            {m.home.joinRoom}
            <ArrowRight size={17} />
          </Button>
          {error && (
            <span id={codeId + "-err"} role="alert" className="entry-error">
              {error}
            </span>
          )}
        </form>
      </section>

      <div className="home-return">
        {me && !me.guest && (
          <Link
            className={glass("frosted") + " home-memory-link"}
            href="/memory"
            {...specularProps()}
          >
            <BookOpen size={17} />
            {m.home.yourMemories}
            <ArrowRight size={15} />
          </Link>
        )}
        <Link href="/usage" className="home-usage">
          <Activity size={16} aria-hidden />
          {m.activity.view}
        </Link>
      </div>
    </main>
  );
}

export function NewRoom() {
  const { me, busy, run, fail, config } = useApp();
  const { locale, m } = useI18n();
  const [sessionType, setSessionType] = useState<"Group" | "Solo">("Group");
  const [mode, setMode] = useState<Mode>("Learn");
  const [format, setFormat] = useState<Format>("Auto");
  const [preparing, setPreparing] = useState("");
  const [memories, setMemories] = useState<RecordView[]>([]);
  const [selected, setSelected] = useState("");
  const [uploads, setUploads] = useState<File[]>([]);
  const uploadId = useId();
  const error = checkUploads(uploads, m.create);
  const solo = sessionType === "Solo";
  const params = new URLSearchParams(location.search);
  useEffect(() => {
    if (params.get("solo") === "1") setSessionType("Solo");
    if (me && !me.guest) {
      setSelected(params.get("from") ?? "");
      api<RecordView[]>("memory").then(setMemories).catch(fail);
    }
  }, [me]);

  return (
    <Page title={solo ? m.create.titleSolo : m.create.titleGroup}>
      {preparing && <Progress large label={preparing} />}
      <form
        className="stack"
        style={preparing ? { display: "none" } : undefined}
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          data.set("language", locale);
          // Files stay in the browser. Only the text of matching pages is sent.
          if (error) {
            e.currentTarget.querySelector("details")?.setAttribute("open", "");
            document.getElementById(uploadId)?.focus();
            return;
          }
          void run(async () => {
            setPreparing(m.create.buildingAgenda);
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
                setPreparing(m.create.buildingAgenda);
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
              label={m.create.displayName}
              placeholder={m.create.displayNamePlaceholder}
              required
              maxLength={textLimits.displayName}
              pattern=".*\S.*"
            />
          )}
          {!me && <AgeConfirm />}
          <Field
            name="topic"
            defaultValue={
              params.get("demo") === "free-fall" ? m.home.demoTopic : undefined
            }
            label={m.create.topicLabel}
            placeholder={m.create.topicPlaceholder}
            required
            maxLength={textLimits.topic}
            pattern=".*\S.*"
          />
        </div>

        <div className="form-section ruled stack">
          <div className="group">
            <span className="field-title">{m.create.whoLabel}</span>
            <div>
              <Segmented<"Group" | "Solo">
                label={m.create.whoLabel}
                value={sessionType}
                options={[
                  { value: "Group", label: m.create.group },
                  { value: "Solo", label: m.create.individual },
                ]}
                onChange={setSessionType}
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
              defaultValue={DEFAULT_PROBLEMS}
            />
          </div>
        </div>

        <details className="materials-picker ruled">
          <summary>
            {m.create.addMaterials}
            {uploads.length ? ` (${uploads.length})` : ""}
          </summary>
          <div className="form-section stack">
            <label className="cl-field">
              {m.create.notesLabel}
              <textarea
                className="cl-input"
                name="notes"
                placeholder={m.create.notesPlaceholder}
                maxLength={textLimits.notes}
              />
            </label>
            <div className="cl-field upload-field">
              <label htmlFor={uploadId} className="cl-private-label">
                <FileText size={16} /> {m.create.scriptsLabel}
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
                          label={m.create.removeFile(file.name)}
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
                {error || m.create.uploadHelp(materialLimits.files)}
              </span>
              {config.ai && (
                <span className="small">{m.legal.uploadNotice}</span>
              )}
            </div>
          </div>
        </details>

        {!!memories.length && (
          <fieldset className="choices ruled">
            <legend>{m.create.continueMemory}</legend>
            {memories.map((mem) => (
              <label key={mem.id} className="choice-check">
                <input
                  type="checkbox"
                  name="memory"
                  value={mem.id}
                  defaultChecked={selected === mem.id}
                />
                <span>{mem.summary.session_title}</span>
              </label>
            ))}
          </fieldset>
        )}

        <div className="between form-footer ruled">
          <span className="small">
            {solo ? m.create.leadSolo : m.create.leadGroup(MAX_PARTICIPANTS)}
          </span>
          <Button type="submit" loading={busy}>
            {busy
              ? solo
                ? m.create.submittingSolo
                : m.create.submittingGroup
              : solo
                ? m.create.submitSolo
                : m.create.submitGroup}
            <ArrowRight size={17} />
          </Button>
        </div>
      </form>
    </Page>
  );
}
