"use client";
import {
  ArrowRight,
  FileText,
  Upload,
  Paperclip,
  ChevronDown,
  UsersRound,
  UserRound,
  X,
} from "lucide-react";
import { useState, useEffect, useId } from "react";
import { Progress } from "./Progress";
import { SessionPlan } from "./SessionPlan";
import { Button, Field, IconButton } from "@/design/components";
import "./start.css";
import {
  MAX_PARTICIPANTS,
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

export function NewRoom() {
  const { me, busy, run, fail, config } = useApp();
  const { locale, m } = useI18n();
  const [params] = useState(() => new URLSearchParams(location.search));
  const [solo, setSolo] = useState(params.get("solo") === "1");
  const [preparing, setPreparing] = useState("");
  const [memories, setMemories] = useState<RecordView[]>([]);
  const [selected, setSelected] = useState("");
  const [uploads, setUploads] = useState<File[]>([]);
  const uploadId = useId();
  const error = checkUploads(uploads, m.create);
  useEffect(() => {
    if (me && !me.guest) {
      setSelected(params.get("from") ?? "");
      api<RecordView[]>("memory").then(setMemories).catch(fail);
    }
  }, [me, params, fail]);

  return (
    <Page
      wide
      className="new-room"
      title={solo ? m.create.titleSolo : m.create.titleGroup}
    >
      {preparing && <Progress large label={preparing} />}
      <form
        className="session-form"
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
          <details
            className="materials-picker ruled"
            open={params.get("materials") === "1"}
          >
            <summary>
              <Paperclip size={17} />
              {m.create.addMaterials}
              {uploads.length ? ` (${uploads.length})` : ""}
              <ChevronDown size={16} />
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
        </div>
        <SessionPlan room={{ params, solo, setSolo }} />

        <div className="between form-footer ruled">
          <span className="small">
            {solo ? <UserRound size={17} /> : <UsersRound size={17} />}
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
