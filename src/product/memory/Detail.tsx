"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  ChevronDown,
  ArrowRight,
  BookOpen,
  LockKeyhole,
  CalendarDays,
} from "lucide-react";
import { AnswerChoices } from "../room/AnswerChoices";
import { AiActivity } from "../AiActivity";
import { Verdict } from "../Verdict";
import { ObservationList } from "./ObservationList";
import type { AnswerReview, RecordView } from "@/lib/contracts";
import { Button, glass } from "@/design/components";
import { api } from "../client";
import { Claim, Page, useApp } from "../shell";
import { useI18n } from "../i18n";
import { MathText, RichText } from "../math";
import { DiscussionInsightView } from "./Discussion";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function Detail() {
  const { me, fail } = useApp(),
    { m } = useI18n(),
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
      <Page title={m.memory.sessionMemory}>
        <p>{m.memory.invalidLink}</p>
        <Link className="cl-button cl-secondary" href="/">
          {m.room.backHome}
        </Link>
      </Page>
    );
  if (!me)
    return (
      <Page title={m.memory.sessionMemory}>
        <Link
          className="cl-button cl-primary"
          href={"/auth?memory=" + encodeURIComponent(id)}
        >
          {m.memory.signInToView}
        </Link>
      </Page>
    );
  if (failed)
    return (
      <Page title={m.memory.sessionMemory}>
        <p>{m.memory.detailLoadError}</p>
        <div className="cl-row">
          <Button onClick={() => location.reload()}>{m.nav.retry}</Button>
          <Link className="cl-button cl-secondary" href="/memory">
            {m.memory.backToMemory}
          </Link>
        </div>
      </Page>
    );
  if (!record)
    return (
      <Page title={m.memory.sessionMemory}>
        <p role="status" className="library-loading">
          {m.memory.openingMemory}
        </p>
      </Page>
    );

  return <MemoryView record={record} />;
}

export function MemoryView({
  record,
  continueHref,
}: {
  record: RecordView;
  continueHref?: string;
}) {
  const { me, config } = useApp();
  const { locale, m } = useI18n();
  const { id, summary: memory } = record;
  const archived = continueHref === undefined;
  const profile = memory.participant_profiles[0];
  const formattedDate = new Intl.DateTimeFormat(locale, {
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
          <div className="memory-heading group">
            <h1>
              <MathText text={memory.session_title} />
            </h1>
            <div className="memory-meta small">
              <time dateTime={record.date}>
                <CalendarDays size={15} aria-hidden />
                {formattedDate}
              </time>
              <span>
                <BookOpen size={15} aria-hidden />
                {m.memory.conceptCount(memory.concepts_covered.length)}
              </span>
              {(archived || !!record.activity?.length) && (
                <AiActivity history={record.activity ?? []} />
              )}
            </div>
          </div>
          <div className="memory-actions">
            {archived && me?.guest ? (
              <Claim id={id} />
            ) : (
              <Link
                className="cl-button cl-primary"
                href={
                  continueHref ?? "/rooms/new?from=" + encodeURIComponent(id)
                }
                prefetch={archived ? undefined : false}
              >
                {m.memory.continueFrom}
                <ArrowRight size={17} aria-hidden />
              </Link>
            )}
          </div>
        </header>

        <div className="memory-spread">
          <div className="memory-notes stack">
            {memory.concepts_covered.length > 0 && (
              <section
                className="memory-section stack"
                aria-labelledby="memory-concepts-heading"
              >
                <h2 id="memory-concepts-heading">{m.memory.conceptsCovered}</h2>
                <div className="memory-concepts">
                  {memory.concepts_covered.map((concept, index) => {
                    const count = concept.check_in_count;
                    const share = concept.group_mastery_score;
                    // Older records lack a count. A zero could also mean no check-ins.
                    const checkIns = count
                      ? `${Math.round(share * count)}/${count}`
                      : share > 0
                        ? `${Math.round(share * 100)}%`
                        : null;
                    const qas = qaByConcept.get(concept.concept_id) ?? [];
                    const review = record.reviews?.[concept.concept_id];
                    const peers = peerByConcept.get(concept.concept_id) ?? [];
                    const hasDetails = qas.length > 0 || peers.length > 0;
                    return (
                      <article
                        className="memory-concept"
                        key={concept.concept_id}
                      >
                        <span className="memory-index" aria-hidden>
                          {index + 1}
                        </span>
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
                                      {m.feedback.yourRevision}{" "}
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
                            {checkIns && (
                              <span className="small">
                                {m.stage.choseGotIt(checkIns)}
                              </span>
                            )}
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
                                {m.memory.questionsAndAnswers(qas.length)}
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
                                  <RichText
                                    className="memory-answer"
                                    text={qa.ideal_answer}
                                  />
                                  {qa.misconceptions_resolved.length > 0 && (
                                    <div className="memory-clarifications">
                                      <span className="small">
                                        {m.memory.clarified}
                                      </span>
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
                                      ? m.memory.peerExplanation
                                      : m.memory.peerPrompt}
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
                <h2>{m.memory.additionalNotes}</h2>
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
            <div className="group">
              <h2 id="memory-progress-heading">{m.memory.yourProgress}</h2>
              <span className="memory-private small">
                <LockKeyhole size={14} aria-hidden />
                {m.memory.privateToYou}
              </span>
            </div>
            <ObservationList
              heading="h3"
              title={m.memory.strengths}
              items={profile.strengths}
              empty={null}
            />
            <ObservationList
              heading="h3"
              title={m.memory.toRevisit}
              items={profile.weaknesses}
              empty={null}
            />
            <ObservationList
              heading="h3"
              title={m.memory.upNext}
              items={profile.recommended_next_topics}
              empty={null}
            />
            {!hasProgress && <p className="small">{m.memory.noProgressYet}</p>}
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
  const { m } = useI18n();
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
          <strong>{m.stage.yourAnswer}</strong>
          <MathText text={review.answer} />
        </div>
      )}
      {review.revision && (
        <div
          className="review-result"
          data-result={review.revision.feedback.verdict}
        >
          <strong>{m.feedback.yourRevision}</strong>
          <MathText text={review.revision.answer} />
          <Verdict verdict={review.revision.feedback.verdict} />
        </div>
      )}
    </>
  );
}
