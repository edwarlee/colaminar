import type { DiscussionInsight } from "@/lib/contracts";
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
  return (
    <section className="stack ruled">
      <h2>Your discussion</h2>
      <p className="small">
        Only you can see this. Speaking time comes from voice activity. Notes on
        understanding need transcription.
      </p>
      <div className="group">
        <h3>Participation</h3>
        <p>
          {speakingTime(participation.spoken_seconds)} spoken ·{" "}
          {participationSummary(participation)}
        </p>
        <ShareMeter share={participation.share} />
      </div>
      {insight.concepts.length ? (
        insight.concepts.map((concept, i) => (
          <article className="group" key={i}>
            <h3>{concept.name}</h3>
            <span className="small">
              {graspLabels[concept.grasp]} · {taskLabels[concept.task]}
            </span>
            {concept.sticking_points.length > 0 && (
              <ul>
                {concept.sticking_points.map((point, j) => (
                  <li key={j}>
                    <MathText text={point} />
                  </li>
                ))}
              </ul>
            )}
          </article>
        ))
      ) : (
        <p className="small">
          {participation.transcribed
            ? "The discussion gave no clear evidence about the concepts."
            : "Turn on transcription in your next session for notes on your understanding."}
        </p>
      )}
    </section>
  );
}
