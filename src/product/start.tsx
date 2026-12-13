"use client";
import Link from "next/link";
import { ArrowRight, Plus, Users, FileText, BookOpen } from "lucide-react";
import { useState, useEffect } from "react";
import { Progress } from "./Progress";
import { FormatPicker } from "./room/Agenda";
import type { Mode, Format } from "@/lib/contracts";
import { Button, Field, glass, Segmented } from "@/design/components";
import {
  ROOM_CODE,
  ROOM_CODE_LENGTH,
  MAX_PDF_BYTES,
  MAX_PDF_MB,
  MAX_PARTICIPANTS,
  textLimits,
} from "@/lib/config/limits";
import type { RecordView } from "@/lib/contracts";
import { api, guest } from "./client";
import { Page, useApp } from "./shell";
export function Home() {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const { me } = useApp();
  return (
    <main className="landing">
      <section className={glass("reading") + " welcome stack"}>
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
  const { me, busy, run, fail } = useApp();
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
          const file = data.get("pdf");
          if (file instanceof File && file.size > MAX_PDF_BYTES)
            return setError(`Choose a PDF up to ${MAX_PDF_MB} MB.`);
          void run(async () => {
            setPreparing(
              file instanceof File && file.size
                ? "Reading material and building your agenda"
                : "Building your agenda",
            );
            try {
              if (!me) await guest(String(data.get("name")).trim());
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
            label="Length (minutes)"
            name="minutes"
            type="number"
            min={5}
            max={240}
            required
            defaultValue={30}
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
            Study PDF (optional)
          </span>
          <input
            type="file"
            name="pdf"
            className="cl-input"
            accept=".pdf,application/pdf"
            onChange={() => setError("")}
          />
          <span role={error ? "alert" : undefined}>
            {error || `One PDF with selectable text, up to ${MAX_PDF_MB} MB.`}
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
