"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { RecordView } from "@/lib/contracts";
import { api } from "../client";
import { Claim, Page, useApp } from "../shell";
import { useI18n } from "../i18n";
import { ObservationList } from "./ObservationList";
import { ArrowUpRight, Plus } from "lucide-react";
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
        <p>{m.memory.guestLead}</p>
        <div>
          {me ? (
            <Claim />
          ) : (
            <Link className="cl-button cl-primary" href="/auth">
              {m.nav.signIn}
            </Link>
          )}
        </div>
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
        .includes(query.replaceAll("_", " ").toLowerCase()),
  );
  function recurring(key: "strengths" | "weaknesses") {
    const counts = new Map<string, number>();
    for (const { summary } of memories ?? [])
      for (const s of new Set(summary.participant_profiles[0][key]))
        counts.set(s, (counts.get(s) ?? 0) + 1);
    return [...counts]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([s, n]) =>
        n === 1 ? s : `${s} (${m.memory.sessionsCount(n)})`,
      );
  }
  return (
    <Page title={m.memory.title} wide>
      <div className="between">
        <p className="small">{m.memory.archiveLead}</p>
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
        <p className="small">{m.memory.loading}</p>
      ) : !memories.length ? (
        <p>{m.memory.empty}</p>
      ) : (
        <>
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
          <div className="split">
            <Field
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
          {!rows?.length && <p>{m.memory.noMatches}</p>}
          <div>
            {rows?.map(({ id, summary: memory, date }) => {
              return (
                <Link
                  className="archive-entry entry"
                  key={id}
                  href={"/memory/" + id}
                >
                  <div className="group">
                    <h2>{memory.session_title}</h2>
                    <div className="archive-entry-meta">
                      <time className="small" dateTime={date}>
                        {new Date(date).toLocaleDateString(locale)}
                      </time>
                      <span className="small">
                        {memory.subject.replaceAll("_", " ")}
                      </span>
                    </div>
                  </div>
                  <ArrowUpRight size={19} />
                </Link>
              );
            })}
          </div>
        </>
      )}
    </Page>
  );
}
