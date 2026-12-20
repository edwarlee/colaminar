"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { RecordView } from "@/lib/contracts";
import { api } from "../client";
import { Page, useApp } from "../shell";
import { useI18n } from "../i18n";
import { StudyInvitation } from "../account/StudyInvitation";
import { MathText } from "../math";
import { ObservationList } from "./ObservationList";
import { ChevronRight, Plus } from "lucide-react";
import { Button, Field } from "@/design/components";

export function Archive() {
  const { me, fail } = useApp();
  const { locale, m } = useI18n();
  const [memories, setMemories] = useState<RecordView[]>();
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [subject, setSubject] = useState("");
  useEffect(() => {
    if (!me || me.guest) return;
    let active = true;
    setFailed(false);
    api<RecordView[]>("memory")
      .then((rows) => active && setMemories(rows))
      .catch((error) => {
        if (!active) return;
        setFailed(true);
        fail(error);
      });
    return () => {
      active = false;
    };
  }, [me, fail]);
  if (!me || me.guest)
    return (
      <Page title={m.memory.title}>
        <StudyInvitation>
          <p>{m.memory.guestLead}</p>
        </StudyInvitation>
      </Page>
    );
  if (memories?.length === 0)
    return (
      <Page title={m.memory.title} wide>
        <StudyInvitation>
          <p>{m.memory.empty}</p>
        </StudyInvitation>
      </Page>
    );
  const rows = memories?.filter(
    ({ summary: memory }) =>
      (!subject || subject === memory.subject) &&
      [
        memory.session_title,
        memory.subject,
        ...memory.subject_tags,
        ...memory.concepts_covered.map((c) => c.name),
      ]
        .join(" ")
        .replaceAll("_", " ")
        .toLowerCase()
        .includes(query.replaceAll("_", " ").trim().toLowerCase()),
  );
  function recurring(key: "strengths" | "weaknesses") {
    const counts = new Map<string, number>();
    for (const { summary } of memories ?? [])
      for (const s of new Set(summary.participant_profiles[0][key]))
        counts.set(s, (counts.get(s) ?? 0) + 1);
    return [...counts]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([s, n]) => (n === 1 ? s : `${s} (${m.memory.sessionsCount(n)})`));
  }
  return (
    <Page title={m.memory.title} wide className="archive-page">
      <div className="between archive-intro">
        <p>{m.memory.archiveLead}</p>
        <Link className="cl-button cl-primary" href="/rooms/new">
          <Plus size={17} />
          {m.home.createRoom}
        </Link>
      </div>
      {failed ? (
        <div className="group">
          <p>{m.memory.loadError}</p>
          <div>
            <Button onClick={() => location.reload()}>{m.nav.retry}</Button>
          </div>
        </div>
      ) : !memories ? (
        <p className="library-loading" role="status">
          {m.memory.loading}
        </p>
      ) : (
        <>
          <div className="split archive-filters">
            <Field
              type="search"
              label={m.memory.searchLabel}
              placeholder={m.memory.searchPlaceholder}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <label className="cl-field">
              {m.memory.subject}
              <select
                className="cl-input"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              >
                <option value="">{m.memory.allSubjects}</option>
                {[
                  ...new Set(memories.map((memory) => memory.summary.subject)),
                ].map((s) => (
                  <option key={s} value={s}>
                    {s.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {!rows?.length ? (
            <p role="status" className="archive-no-results">
              {m.memory.noMatches}
            </p>
          ) : (
            <div>
              {rows.map(({ id, summary: memory, date }) => (
                <Link className="archive-entry" key={id} href={"/memory/" + id}>
                  <time className="small" dateTime={date}>
                    {new Date(date).toLocaleDateString(locale, {
                      dateStyle: "medium",
                    })}
                  </time>
                  <div className="group">
                    <h2>
                      <MathText text={memory.session_title} />
                    </h2>
                    <div className="archive-entry-meta small">
                      {memory.subject.replaceAll("_", " ") !==
                        memory.session_title && (
                        <span>{memory.subject.replaceAll("_", " ")}</span>
                      )}
                      <span>
                        {m.memory.conceptCount(memory.concepts_covered.length)}
                      </span>
                    </div>
                  </div>
                  <ChevronRight size={18} aria-hidden />
                </Link>
              ))}
            </div>
          )}
          <div className="split ruled">
            <ObservationList
              title={m.memory.strengths}
              items={recurring("strengths")}
            />
            <ObservationList
              title={m.memory.toRevisit}
              items={recurring("weaknesses")}
            />
          </div>
        </>
      )}
    </Page>
  );
}
