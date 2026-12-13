import type { DiscussionInsight, Memory } from "@/lib/contracts";
import { graspLabels, participationSummary, speakingTime } from "./Discussion";

export function downloadMemory(
  memory: Memory,
  format: "json" | "markdown",
  discussion: DiscussionInsight | null = null,
) {
  const markdown = format === "markdown";
  const profile = memory.participant_profiles[0];
  const content = markdown
    ? [
        "# " + memory.session_title,
        memory.subject,
        ...memory.concepts_covered.map(
          (c) => "## " + c.name + "\n\n" + c.key_takeaway,
        ),
        ...memory.qa_pairs.map(
          (q) =>
            "### " +
            q.question +
            "\n\n" +
            q.ideal_answer +
            "\n\n" +
            q.misconceptions_resolved
              .map((x) => x.misconception + " → " + x.resolution)
              .join("\n"),
        ),
        "## Peer explanations",
        ...memory.peer_explanations.map((p) => p.explanation_summary),
        "## Strengths",
        ...profile.strengths,
        "## To revisit",
        ...profile.weaknesses,
        "## Next topics",
        ...profile.recommended_next_topics,
        ...(discussion
          ? [
              "## Your discussion",
              speakingTime(discussion.participation.spoken_seconds) +
                " spoken · " +
                participationSummary(discussion.participation),
              ...discussion.concepts.map((c) =>
                [
                  "### " + c.name,
                  graspLabels[c.grasp],
                  ...c.sticking_points.map((p) => "- " + p),
                ].join("\n\n"),
              ),
            ]
          : []),
      ].join("\n\n")
    : JSON.stringify(discussion ? { ...memory, discussion } : memory, null, 2);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([content], {
      type: markdown ? "text/markdown" : "application/json",
    }),
  );
  a.download = "colaminar-memory." + (markdown ? "md" : "json");
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
