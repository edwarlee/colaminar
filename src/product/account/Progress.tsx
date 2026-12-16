"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { RecordView } from "@/lib/contracts";
import { api } from "../client";
import { Button } from "@/design/components";
import { Claim, Page, useApp } from "../shell";
import { useI18n } from "../i18n";
import { ObservationList } from "../memory/ObservationList";
import {
  participationSummary,
  ShareMeter,
  speakingTime,
} from "../memory/Discussion";

// The student's own spoken-discussion record across sessions. Built from private evaluations only.
export function Progress() {
  const { me, fail } = useApp();
  const { locale, m } = useI18n();
  const [records, setRecords] = useState<RecordView[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!me || me.guest) return;
    let active = true;
    setFailed(false);
    api<RecordView[]>("memory")
      .then((rows) => active && setRecords(rows))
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
      <Page title={m.progress.title}>
        <p>{m.progress.guestLead}</p>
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
  if (failed)
    return (
      <Page title={m.progress.title}>
        <p>{m.progress.loadError}</p>
        <div>
          <Button onClick={() => location.reload()}>{m.nav.retry}</Button>
        </div>
      </Page>
    );
  if (!records)
    return (
      <Page title={m.progress.title}>
        <p>{m.progress.loading}</p>
      </Page>
    );
  const sessions = records.filter((r) => r.discussion);
  // Newest first, so the first evidence seen for a concept is the latest.
  const latest = new Map<
    string,
    { grasp: string; points: string[]; title: string }
  >();
  for (const { discussion, summary } of sessions)
    for (const concept of discussion!.concepts)
      if (concept.grasp !== "not shown" && !latest.has(concept.name))
        latest.set(concept.name, {
          grasp: concept.grasp,
          points: concept.sticking_points,
          title: summary.session_title,
        });
  const solid = [...latest].filter(([, c]) => c.grasp === "solid");
  const open = [...latest].filter(([, c]) => c.grasp !== "solid");
  return (
    <Page title={m.progress.title} wide>
      <p>{m.progress.intro}</p>
      {!sessions.length ? (
        <p>{m.progress.empty}</p>
      ) : (
        <>
          <div className="split ruled">
            <ObservationList
              title={m.progress.conceptsThatSit}
              items={solid.map(([name, c]) => name + " · " + c.title)}
            />
            <ObservationList
              title={m.progress.whereItSticks}
              items={open.map(
                ([name, c]) =>
                  name +
                  " · " +
                  m.memory.grasp[c.grasp as keyof typeof m.memory.grasp] +
                  (c.points.length ? ": " + c.points.join("; ") : ""),
              )}
            />
          </div>
          <section className="stack ruled">
            <h2>{m.progress.participationBySession}</h2>
            <div>
              {sessions
                .slice(0, 12)
                .map(({ id, date, summary, discussion }) => (
                  <Link key={id} href={"/memory/" + id} className="session-row">
                    <strong>{summary.session_title}</strong>
                    <span className="small">
                      {new Date(date).toLocaleDateString(locale)} ·{" "}
                      {speakingTime(discussion!.participation.spoken_seconds)}{" "}
                      {m.progress.spoken} ·{" "}
                      {participationSummary(discussion!.participation, m.memory)}
                    </span>
                    <ShareMeter share={discussion!.participation.share} />
                  </Link>
                ))}
            </div>
          </section>
        </>
      )}
    </Page>
  );
}
