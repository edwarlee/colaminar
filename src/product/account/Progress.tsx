"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { RecordView } from "@/lib/contracts";
import { api } from "../client";
import { Button } from "@/design/components";
import { Claim, Page, useApp } from "../shell";
import { ObservationList } from "../memory/ObservationList";
import {
  graspLabels,
  participationSummary,
  ShareMeter,
  speakingTime,
} from "../memory/Discussion";

// The student's own spoken-discussion record across sessions. Built from private evaluations only.
export function Progress() {
  const { me, fail } = useApp();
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
      <Page title="Learning profile">
        <p>Follow your understanding and participation across sessions.</p>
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
  if (failed)
    return (
      <Page title="Learning profile">
        <p>Could not load your sessions.</p>
        <div>
          <Button onClick={() => location.reload()}>Retry</Button>
        </div>
      </Page>
    );
  if (!records)
    return (
      <Page title="Learning profile">
        <p>Loading your sessions…</p>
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
    <Page title="Learning profile" wide>
      <p>
        What your spoken discussions show about your understanding and how you
        take part. Only you can see this page.
      </p>
      {!sessions.length ? (
        <p>
          Join voice in your next session. Turn on transcription for notes on
          your understanding.
        </p>
      ) : (
        <>
          <div className="split ruled">
            <ObservationList
              title="Concepts that sit"
              items={solid.map(([name, c]) => name + " · " + c.title)}
            />
            <ObservationList
              title="Where it sticks"
              items={open.map(
                ([name, c]) =>
                  name +
                  " · " +
                  graspLabels[c.grasp as keyof typeof graspLabels] +
                  (c.points.length ? ": " + c.points.join("; ") : ""),
              )}
            />
          </div>
          <section className="stack ruled">
            <h2>Participation by session</h2>
            <div>
              {sessions
                .slice(0, 12)
                .map(({ id, date, summary, discussion }) => (
                  <Link key={id} href={"/memory/" + id} className="session-row">
                    <strong>{summary.session_title}</strong>
                    <span className="small">
                      {new Date(date).toLocaleDateString()} ·{" "}
                      {speakingTime(discussion!.participation.spoken_seconds)}{" "}
                      spoken · {participationSummary(discussion!.participation)}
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
