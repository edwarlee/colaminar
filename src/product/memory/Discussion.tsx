import { LockKeyhole } from "lucide-react";
import type { DiscussionInsight } from "@/lib/contracts";
import { glass } from "@/design/components";
import { MathText } from "../math";

export const graspLabels: Record<
  DiscussionInsight["concepts"][number]["grasp"],
  string
> = {
  "not shown": "No spoken evidence",
  struggling: "Still struggling",
  partial: "Partly understood",
  solid: "Understood",
};
const taskLabels: Record<
  DiscussionInsight["concepts"][number]["task"],
  string
> = {
  unclear: "Task understanding unclear",
  no: "Task misread",
  partly: "Task partly understood",
  yes: "Task understood",
};

export function speakingTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return minutes ? `${minutes} min ${seconds % 60} s` : `${seconds} s`;
}

export function participationSummary(p: DiscussionInsight["participation"]) {
  return [
    p.share === null
      ? "No speech recorded"
      : `${Math.round(p.share * 100)}% of the group's speaking time`,
    `${p.turns} ${p.turns === 1 ? "turn" : "turns"}`,
    ...(p.transcribed
      ? [
          `${p.explanations} explained`,
          `${p.questions} asked`,
          `${p.responses} replied`,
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
  const { participation } = insight;
  const sharePercent =
    participation.share === null
      ? null
      : Math.round(participation.share * 100);
  return (
    <section
      className={glass("frosted") + " memory-panel memory-discussion stack"}
      aria-labelledby="memory-discussion-heading"
    >
      <div className="memory-section-head">
        <div className="group">
          <h2 id="memory-discussion-heading">Your discussion</h2>
          <p className="small memory-private">
            <LockKeyhole size={14} />
            Private to you
          </p>
        </div>
      </div>

      <div className="memory-participation">
        <div className="memory-stats">
          <div className="memory-stat">
            <span className="memory-stat-value">
              {speakingTime(participation.spoken_seconds)}
            </span>
            <span className="small">Spoken</span>
          </div>
          <div className="memory-stat">
            <span className="memory-stat-value">
              {sharePercent === null ? "—" : `${sharePercent}%`}
            </span>
            <span className="small">Group share</span>
          </div>
          <div className="memory-stat">
            <span className="memory-stat-value">{participation.turns}</span>
            <span className="small">
              {participation.turns === 1 ? "Turn" : "Turns"}
            </span>
          </div>
          {participation.transcribed && (
            <>
              <div className="memory-stat">
                <span className="memory-stat-value">
                  {participation.explanations}
                </span>
                <span className="small">Explained</span>
              </div>
              <div className="memory-stat">
                <span className="memory-stat-value">
                  {participation.questions}
                </span>
                <span className="small">Asked</span>
              </div>
              <div className="memory-stat">
                <span className="memory-stat-value">
                  {participation.responses}
                </span>
                <span className="small">Replied</span>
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
                <h3>{concept.name}</h3>
                <span className="small">
                  {graspLabels[concept.grasp]}
                  {concept.task !== "unclear"
                    ? ` — ${taskLabels[concept.task]}`
                    : ""}
                </span>
              </div>
              {concept.sticking_points.length > 0 && (
                <ul className="memory-bullets">
                  {concept.sticking_points.map((point, j) => (
                    <li key={j}>
                      <MathText text={point} />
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
            ? "No clear spoken notes were recorded for individual concepts."
            : "Turn on transcription in your next session for spoken notes on your understanding."}
        </p>
      )}
    </section>
  );
}
