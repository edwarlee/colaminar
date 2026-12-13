"use client";
import Link from "next/link";
import { ArrowRight, Plus, Users, FileText, BookOpen } from "lucide-react";
import { useState, useEffect } from "react";
import { Lens } from "./Lens";
import { Progress } from "./Progress";
import { FormatPicker } from "./room/Agenda";
import type { Mode, Format } from "@/lib/contracts";
import { Button, Field, glass, Segmented } from "@/design/components";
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
  const { me } = useApp();
  return (
    <main className="landing">
      <section className={glass("reading") + " welcome stack"}>
        <Lens />
        <h1>Study together.</h1>
        <p>
          Bring a question, compare your reasoning and teach each other. Keep
          what you learn in a shared session Memory.
        </p>
        <div className="cl-row">
          <Link className="cl-button cl-primary" href="/rooms/new">
            <Plus size={19} />
            Create a room
          </Link>
          {me && !me.guest && (
            <Link className="navlink" href="/memory">
              <BookOpen size={18} />
              Your Memories
            </Link>
          )}
        </div>
      </section>
      <section className={glass("frosted") + " join stack"}>
        <h2 className="cl-row">
          <Users size={20} />
          Join a room
        </h2>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            if (!ROOM_CODE.test(code))
              return setError("Enter all six letters or numbers.");
            location.assign("/rooms/" + code);
          }}
        >
          <Field
            label="Room code"
            placeholder="ABC123"
            autoComplete="off"
            value={code}
            error={error}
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
          <Button variant="secondary" type="submit">
            Join room <ArrowRight size={18} />
          </Button>
        </form>
      </section>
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
  const [error, setError] = useState("");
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
          const uploads = data
            .getAll("files")
            .filter(
              (f): f is File => f instanceof File && (f.size > 0 || !!f.name),
            );
          data.delete("files");
          const problem = checkUploads(uploads);
          if (problem) return setError(problem);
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
        <div className="group">
          <Segmented<Mode>
            label="Study mode"
            value={mode}
            options={[{ value: "Learn" }, { value: "Exam" }]}
            onChange={setMode}
          />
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
        <label className="cl-field">
          Notes or syllabus (optional)
          <textarea
            className="cl-input"
            name="notes"
            placeholder="Paste an exercise, lecture notes or a reading list"
            maxLength={textLimits.notes}
          />
        </label>
        <label className="cl-field">
          <span className="cl-row">
            <FileText size={18} />
            Scripts and worksheets (optional)
          </span>
          <input
            type="file"
            name="files"
            multiple
            className="cl-input"
            accept={acceptedMaterial}
            onChange={(e) =>
              setError(checkUploads(Array.from(e.currentTarget.files ?? [])))
            }
          />
          <span role={error ? "alert" : undefined}>
            {error ||
              `PDF, Word or photos, up to ${materialLimits.files} files. Only pages on your topic are used.`}
          </span>
        </label>
        {!!memories.length && (
          <fieldset className="choices">
            <legend>Continue from past Memory</legend>
            {memories.map((m) => (
              <label key={m.id}>
                <input
                  type="checkbox"
                  name="memory"
                  value={m.id}
                  defaultChecked={selected === m.id}
                />
                {m.summary.session_title}
              </label>
            ))}
          </fieldset>
        )}
        <div className="between">
          <span className="small">
            Private · Up to {MAX_PARTICIPANTS} students
          </span>
          <Button type="submit" disabled={busy}>
            {busy ? "Building agenda…" : "Create room"}
            <ArrowRight size={18} />
          </Button>
        </div>
      </form>
    </Page>
  );
}
