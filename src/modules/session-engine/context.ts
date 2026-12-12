import type { StudyRoom } from "@/db/schema";

// Score small overlapping excerpts locally so chat never has to resend an entire PDF.
export function excerpts(source: string, query: string) {
  const words = new Set(
    query
      .toLowerCase()
      .match(/[\p{L}\p{N}]{3,}/gu)
      ?.slice(0, 100),
  );
  const chunks = [];
  for (let i = 0; i < source.length; i += 850) {
    const text = source.slice(i, i + 1000);
    const tokens = new Set(text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu));
    const score = [...words].filter((word) => tokens.has(word)).length;
    if (score) chunks.push({ text, score });
  }
  return chunks
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((c) => c.text);
}

export function sharedContext(
  room: Pick<StudyRoom, "source" | "title" | "phase" | "idx" | "plan">,
  query: string,
) {
  const concept = room.plan.concepts[room.idx];
  return {
    topic: room.title,
    mode: room.plan.mode ?? "Learn",
    phase: room.phase,
    concept,
    previous: room.plan.concepts
      .slice(0, room.idx)
      .slice(-12)
      .map((c) => ({
        name: c.name.slice(0, 120),
        options: c.options?.map((option) => option.slice(0, 100)),
        question: c.question.slice(0, 450),
        recap: c.recap,
      })),
    material: excerpts(room.source, query + " " + concept.name),
  };
}
