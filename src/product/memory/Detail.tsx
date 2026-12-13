"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { RecordView } from "@/lib/contracts";
import { api } from "../client";
import { Claim, Page, useApp } from "../shell";
import { ObservationList } from "./ObservationList";
import { useParams } from "next/navigation";
import { Download } from "lucide-react";
import { Button } from "@/design/components";
import { MathText } from "../math";
import { downloadMemory } from "./download";
import { DiscussionInsightView } from "./Discussion";

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function Detail() {
  const { me, fail, config } = useApp(),
    { id } = useParams<{ id: string }>();
  const valid = !!id && uuid.test(id);
  const [record, setRecord] = useState<RecordView>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!me || !valid) return;
    let active = true;
    setRecord(undefined);
    setFailed(false);
    api<RecordView[]>("memory/" + encodeURIComponent(id))
      .then((rows) => {
        if (!active) return;
        if (rows[0]) setRecord(rows[0]);
        else setFailed(true);
      })
      .catch((error) => {
        if (!active) return;
        setFailed(true);
        fail(error);
      });
    return () => {
      active = false;
    };
  }, [id, me, valid]);
  if (!valid)
    return (
      <Page title="Session Memory">
        <p>This Memory link isn’t valid.</p>
        <Link className="cl-button cl-secondary" href="/">
          Back to home
        </Link>
      </Page>
    );
  if (!me)
    return (
      <Page title="Session Memory">
        <Link
          className="cl-button cl-primary"
          href={"/auth?memory=" + encodeURIComponent(id)}
        >
          Sign in to view this session
        </Link>
      </Page>
    );
  if (failed)
    return (
      <Page title="Session Memory">
        <p>This Memory couldn’t be loaded.</p>
        <div className="cl-row">
          <Button onClick={() => location.reload()}>Retry</Button>
          <Link className="cl-button cl-secondary" href="/memory">
            Back to Memory
          </Link>
        </div>
      </Page>
    );
  if (!record)
    return (
      <Page title="Session Memory">
        <p>Opening Memory…</p>
      </Page>
    );
  const { summary: memory } = record,
    profile = memory.participant_profiles[0];
  return (
    <Page title={memory.session_title} wide>
      <p className="small">
        Session Memory · {new Date(record.date).toLocaleDateString()} ·{" "}
        {memory.subject_tags.join(" · ") || memory.subject}
      </p>
      {me.guest ? (
        <Claim id={id} />
      ) : (
        <div className="cl-row">
          <Link
            className="cl-button cl-primary"
            href={"/rooms/new?from=" + encodeURIComponent(id)}
          >
            Continue from this Memory
          </Link>
          {(["json", "markdown"] as const).map((format) => (
            <Button
              variant="secondary"
              key={format}
              onClick={() => downloadMemory(memory, format, record.discussion)}
            >
              <Download size={18} />
              {format === "markdown" ? "Markdown" : "Export JSON"}
            </Button>
          ))}
        </div>
      )}
      <section className="stack ruled">
        <h2>Your progress</h2>
        <div className="split">
          <ObservationList title="Strengths" items={profile.strengths} />
          <ObservationList title="To revisit" items={profile.weaknesses} />
        </div>
        <ObservationList
          title="Recommended next topics"
          items={profile.recommended_next_topics}
        />
      </section>
      {record.discussion && (
        <DiscussionInsightView insight={record.discussion} />
      )}
      <section className="stack ruled">
        <h2>Concepts covered</h2>
        {memory.concepts_covered.map((c) => (
          <article className="group" key={c.concept_id}>
            <h3>{c.name}</h3>
            <span className="small">
              {c.difficulty} · {Math.round(c.group_mastery_score * 100)}% group
              mastery
            </span>
            <p>
              <MathText text={c.key_takeaway} />
            </p>
          </article>
        ))}
      </section>
      <section className="stack ruled">
        <h2>Questions and discussion</h2>
        {memory.qa_pairs.map((q, i) => (
          <article className="group" key={i}>
            <strong>
              <MathText text={q.question} />
            </strong>
            <p>
              <MathText text={q.ideal_answer} />
            </p>
            {q.misconceptions_resolved.map((x, j) => (
              <p key={j}>
                <MathText text={x.misconception} /> →{" "}
                <MathText text={x.resolution} />
              </p>
            ))}
          </article>
        ))}
      </section>
      <ObservationList
        title={config.ai ? "Peer explanations" : "Peer prompts"}
        items={memory.peer_explanations.map((e) => e.explanation_summary)}
      />
    </Page>
  );
}
