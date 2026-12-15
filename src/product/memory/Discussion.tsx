import { LockKeyhole } from "lucide-react";
import type { DiscussionInsight } from "@/lib/contracts";
import { glass } from "@/design/components";
import type { Messages } from "@/lib/i18n";
import { messages } from "@/lib/i18n";
import { useI18n } from "../i18n";
import { MathText, RichText } from "../math";

export const graspLabels = messages.en.memory.grasp;

export function speakingTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return minutes ? `${minutes} min ${seconds % 60} s` : `${seconds} s`;
}

export function participationSummary(
  p: DiscussionInsight["participation"],
  t: Messages["memory"] = messages.en.memory,
) {
  return [
    p.share === null
      ? t.noSpeechRecorded
      : t.shareOfGroup(Math.round(p.share * 100)),
    t.turnsCount(p.turns),
    ...(p.transcribed
      ? [
          t.explainedCount(p.explanations),
          t.askedCount(p.questions),
          t.repliedCount(p.responses),
        ]
      : []),
  ].join(" · ");
}

// The value is always written out. The bar only repeats it.
export function ShareMeter({ share }: { share: number | null }) {
  return (
    <span className="share-meter" aria-hidden>
      <span style={{ width: `${Math.round((share ?? 0) * 100)}%` }} />
    </span>
  );
}

export function DiscussionInsightView({
  insight,
}: {
  insight: DiscussionInsight;
}) {
  const { m } = useI18n();
  const { participation } = insight;
  const sharePercent =
    participation.share === null ? null : Math.round(participation.share * 100);
  return (
    <section
      className={glass("reading") + " memory-panel memory-discussion stack"}
      aria-labelledby="memory-discussion-heading"
    >
      <div className="between">
        <h2 id="memory-discussion-heading">{m.memory.yourDiscussion}</h2>
        <span className="meta-pill memory-private">
          <LockKeyhole size={13} aria-hidden />
          {m.memory.privateToYou}
        </span>
      </div>

      <div className="memory-participation">
        <div className="memory-stats">
          <div className="memory-stat">
            <span className="memory-stat-value">
              {speakingTime(participation.spoken_seconds)}
            </span>
            <span className="small">{m.memory.statSpoken}</span>
          </div>
          <div className="memory-stat">
            <span className="memory-stat-value">
              {sharePercent === null ? "—" : `${sharePercent}%`}
            </span>
            <span className="small">{m.memory.statGroupShare}</span>
          </div>
          <div className="memory-stat">
            <span className="memory-stat-value">{participation.turns}</span>
            <span className="small">
              {participation.turns === 1
                ? m.memory.statTurn
                : m.memory.statTurns}
            </span>
          </div>
          {participation.transcribed && (
            <>
              <div className="memory-stat">
                <span className="memory-stat-value">
                  {participation.explanations}
                </span>
                <span className="small">{m.memory.statExplained}</span>
              </div>
              <div className="memory-stat">
                <span className="memory-stat-value">
                  {participation.questions}
                </span>
                <span className="small">{m.memory.statAsked}</span>
              </div>
              <div className="memory-stat">
                <span className="memory-stat-value">
                  {participation.responses}
                </span>
                <span className="small">{m.memory.statReplied}</span>
              </div>
            </>
          )}
        </div>
        {sharePercent !== null && <ShareMeter share={participation.share} />}
      </div>

      {insight.concepts.length ? (
        <div className="memory-concept-notes">
          {insight.concepts.map((concept, i) => (
            <article className="memory-discussion-row" key={i}>
              <div className="between">
                <h3>
                  <MathText text={concept.name} />
                </h3>
                <span className="small">
                  {m.memory.grasp[concept.grasp]}
                  {concept.task !== "unclear"
                    ? ` — ${m.memory.task[concept.task]}`
                    : ""}
                </span>
              </div>
              {concept.sticking_points.length > 0 && (
                <ul className="memory-bullets">
                  {concept.sticking_points.map((point, j) => (
                    <li key={j}>
                      <RichText text={point} />
                    </li>
                  ))}
                </ul>
              )}
            </article>
          ))}
        </div>
      ) : (
        <p className="small">
          {participation.transcribed
            ? m.memory.noSpokenNotes
            : m.memory.turnOnTranscription}
        </p>
      )}
    </section>
  );
}
