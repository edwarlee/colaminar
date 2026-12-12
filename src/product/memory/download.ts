import type { Memory } from "@/lib/contracts";

export function downloadMemory(memory: Memory, format: "json" | "markdown") {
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
      ].join("\n\n")
    : JSON.stringify(memory, null, 2);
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
