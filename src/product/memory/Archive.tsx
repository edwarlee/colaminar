"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { RecordView } from "@/lib/contracts";
import { api } from "../client";
import { Claim, Page, useApp } from "../shell";
import { ObservationList } from "./ObservationList";
import { ArrowUpRight, Plus } from "lucide-react";
import { Button, Field } from "@/design/components";

export function Archive() {
  const { me, fail } = useApp();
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
      <Page title="Memory">
        <p>Save your sessions and pick up where you left off.</p>
        <div>
          {me ? (
            <Claim />
          ) : (
            <Link className="cl-button cl-primary" href="/auth">
              Sign in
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
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  function recurring(key: "strengths" | "weaknesses") {
    const counts = new Map<string, number>();
    for (const { summary } of memories ?? [])
      for (const s of new Set(summary.participant_profiles[0][key]))
        counts.set(s, (counts.get(s) ?? 0) + 1);
    return [...counts]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([s, n]) => (n === 1 ? s : s + " (" + n + " sessions)"));
  }
  return (
    <Page title="Memory" wide>
      <div className="between">
        <p className="small">Your study sessions and what to revisit.</p>
        <Link className="cl-button cl-primary" href="/rooms/new">
          <Plus size={17} />
          Create a room
        </Link>
      </div>
      {failed ? (
        <div className="group">
          <p>Could not load your Memories.</p>
          <div>
            <Button onClick={() => location.reload()}>Retry</Button>
          </div>
        </div>
      ) : !memories ? (
        <p className="small">Loading Memories…</p>
      ) : !memories.length ? (
        <p>Finish your first session to see your notes here.</p>
      ) : (
        <>
          <div className="split ruled">
            <ObservationList title="Strengths" items={recurring("strengths")} />
            <ObservationList
              title="To revisit"
              items={recurring("weaknesses")}
            />
          </div>
          <div className="split">
            <Field
              label="Search Memories"
              placeholder="Topic, concept or tag"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <label className="cl-field">
              Subject
              <select
                className="cl-input"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              >
                <option value="">All subjects</option>
                {[
                  ...new Set(memories.map((memory) => memory.summary.subject)),
                ].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          </div>
          {!rows?.length && <p>No sessions match these filters.</p>}
          <div>
            {rows?.map(({ id, summary: memory, date }) => {
              const tags = memory.subject_tags.length
                ? memory.subject_tags.slice(0, 3)
                : memory.subject
                  ? [memory.subject]
                  : [];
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
                        {new Date(date).toLocaleDateString()}
                      </time>
                      {tags.map((tag) => (
                        <span className="meta-pill" key={tag}>
                          {tag}
                        </span>
                      ))}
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
