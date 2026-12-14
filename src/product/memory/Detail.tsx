"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { AnswerChoices } from "../room/AnswerChoices";
import { Verdict } from "../Verdict";
import { ObservationList } from "./ObservationList";
import type { AnswerReview, RecordView } from "@/lib/contracts";
import { Button, glass } from "@/design/components";
import { api } from "../client";
import { Claim, Page, useApp } from "../shell";
import { MathText, RichText } from "../math";
import { DiscussionInsightView } from "./Discussion";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

  const { summary: memory } = record;
  const profile = memory.participant_profiles[0];
  const formattedDate = new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
  }).format(new Date(record.date));

  const conceptIds = new Set(memory.concepts_covered.map((c) => c.concept_id));
  const qaByConcept = new Map<string, typeof memory.qa_pairs>();
  const extraQa: typeof memory.qa_pairs = [];
  for (const qa of memory.qa_pairs) {
    if (conceptIds.has(qa.concept_id)) {
      qaByConcept.set(qa.concept_id, [
        ...(qaByConcept.get(qa.concept_id) ?? []),
        qa,
      ]);
    } else {
      extraQa.push(qa);
    }
  }
  const peerByConcept = new Map<string, typeof memory.peer_explanations>();
  const extraPeers: typeof memory.peer_explanations = [];
  for (const peer of memory.peer_explanations) {
    if (conceptIds.has(peer.concept_id)) {
      peerByConcept.set(peer.concept_id, [
        ...(peerByConcept.get(peer.concept_id) ?? []),
        peer,
      ]);
    } else {
      extraPeers.push(peer);
    }
  }

  const hasProgress =
    profile.strengths.length > 0 ||
    profile.weaknesses.length > 0 ||
    profile.recommended_next_topics.length > 0;

  return (
    <main className="memory-layout stack">
      <article className={glass("reading") + " memory-panel stack"}>
        <header className="memory-header">
          <div className="memory-meta">
            <time className="small" dateTime={record.date}>
              {formattedDate}
            </time>
            <div className="memory-actions">
              {me.guest ? (
                <Claim id={id} />
              ) : (
                <Link
                  className="cl-button cl-primary"
                  href={"/rooms/new?from=" + encodeURIComponent(id)}
                >
                  Continue from this Memory
                </Link>
              )}
            </div>
          </div>
          <h1>
            <MathText text={memory.session_title} />
          </h1>
        </header>

        <div className="memory-spread">
          <div className="memory-notes stack">
            {memory.concepts_covered.length > 0 && (
              <section
                className="memory-section stack"
                aria-labelledby="memory-concepts-heading"
              >
                <h2 id="memory-concepts-heading">Concepts covered</h2>
                <div className="memory-concepts">
                  {memory.concepts_covered.map((concept) => {
                    const masteryPct = Math.round(
                      concept.group_mastery_score * 100,
                    );
                    const qas = qaByConcept.get(concept.concept_id) ?? [];
                    const review = record.reviews?.[concept.concept_id];
                    const peers = peerByConcept.get(concept.concept_id) ?? [];
                    const hasDetails = qas.length > 0 || peers.length > 0;
                    return (
                      <article
                        className="memory-concept"
                        key={concept.concept_id}
                      >
                        <div className="memory-concept-head">
                          <h3>
                            <MathText text={concept.name} />
                          </h3>
                          <div className="memory-context">
                            {review &&
                              qas.some(
                                (qa) => qa.question === review.question,
                              ) && (
                                <>
                                  <Verdict verdict={review.verdict} />
                                  {review.revision && (
                                    <span className="memory-revision small">
                                      Revision{" "}
                                      <Verdict
                                        verdict={
                                          review.revision.feedback.verdict
                                        }
                                      />
                                    </span>
                                  )}
                                </>
                              )}
                            <span className="small">{concept.difficulty}</span>
                            <span className="small">
                              {masteryPct
                                ? `${masteryPct}% of check-ins said “Got it”`
                                : "No “Got it” check-ins"}
                            </span>
                          </div>
                        </div>
                        <RichText
                          className="memory-takeaway"
                          text={concept.key_takeaway}
                        />
                        {hasDetails && (
                          <details className="memory-disclosure">
                            <summary>
                              <ChevronDown size={16} />
                              <span>
                                {qas.length > 1
                                  ? `Questions and worked answers (${qas.length})`
                                  : "Question and worked answer"}
                              </span>
                            </summary>
                            <div className="memory-disclosure-body">
                              {qas.map((qa, i) => (
                                <div className="memory-qa" key={i}>
                                  <RichText
                                    className="memory-question"
                                    text={qa.question}
                                  />
                                  {review?.question === qa.question && (
                                    <Submission review={review} />
                                  )}
                                  <strong className="small">
                                    Worked answer
                                  </strong>
                                  <RichText
                                    className="memory-answer"
                                    text={qa.ideal_answer}
                                  />
                                  {qa.misconceptions_resolved.length > 0 && (
                                    <div className="memory-clarifications">
                                      <span className="small">Clarified</span>
                                      <ul className="memory-bullets">
                                        {qa.misconceptions_resolved.map(
                                          (x, j) => (
                                            <li key={j}>
                                              <RichText
                                                text={x.misconception}
                                              />{" "}
                                              → <MathText text={x.resolution} />
                                            </li>
                                          ),
                                        )}
                                      </ul>
                                    </div>
                                  )}
                                </div>
                              ))}
                              {peers.length > 0 && (
                                <div className="memory-peers">
                                  <span className="small">
                                    {config.ai
                                      ? "Peer explanation"
                                      : "Peer prompt"}
                                  </span>
                                  {peers.map((peer, i) => (
                                    <RichText
                                      key={i}
                                      text={peer.explanation_summary}
                                    />
                                  ))}
                                </div>
                              )}
                            </div>
                          </details>
                        )}
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {(extraQa.length > 0 || extraPeers.length > 0) && (
              <section className="memory-section stack">
                <h2>Additional notes</h2>
                {extraQa.map((qa, i) => (
                  <details className="memory-disclosure" key={`qa-${i}`}>
                    <summary>
                      <ChevronDown size={16} />
                      <span>
                        <MathText text={qa.question} />
                      </span>
                    </summary>
                    <div className="memory-disclosure-body">
                      <RichText
                        className="memory-answer"
                        text={qa.ideal_answer}
                      />
                    </div>
                  </details>
                ))}
                {extraPeers.length > 0 && (
                  <ul className="memory-bullets">
                    {extraPeers.map((peer, i) => (
                      <li key={`peer-${i}`}>
                        <RichText text={peer.explanation_summary} />
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </div>
          <aside
            className="memory-progress stack"
            aria-labelledby="memory-progress-heading"
          >
            <h2 id="memory-progress-heading">Your progress</h2>
            <ObservationList
              title="Strengths"
              items={profile.strengths}
              empty={null}
            />
            <ObservationList
              title="To revisit"
              items={profile.weaknesses}
              empty={null}
            />
            <ObservationList
              title="Up next"
              items={profile.recommended_next_topics}
              empty={null}
            />
            {!hasProgress && (
              <p className="small">
                Complete a problem or check-in to collect personal takeaways
                here.
              </p>
            )}
          </aside>
        </div>
      </article>

      {record.discussion && (
        <DiscussionInsightView insight={record.discussion} />
      )}
    </main>
  );
}

function Submission({ review }: { review: AnswerReview }) {
  return (
    <>
      {review.options ? (
        <AnswerChoices
          options={review.options}
          value={review.answer}
          correctAnswer={review.correctAnswer}
        />
      ) : (
        <div className="review-result" data-result={review.verdict}>
          <strong>Your answer</strong>
          <MathText text={review.answer} />
        </div>
      )}
      {review.revision && (
        <div
          className="review-result"
          data-result={review.revision.feedback.verdict}
        >
          <strong>Your revision</strong>
          <MathText text={review.revision.answer} />
          <Verdict verdict={review.revision.feedback.verdict} />
        </div>
      )}
    </>
  );
}
