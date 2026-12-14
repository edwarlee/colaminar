import { Check, PencilLine, X, CircleDashed } from "lucide-react";
import type { Feedback } from "@/lib/contracts";

export function Verdict({ verdict }: { verdict: Feedback["verdict"] }) {
  const Mark = {
    Correct: Check,
    Incorrect: X,
    "Partially correct": CircleDashed,
    "Self-review": PencilLine,
  }[verdict];
  return (
    <strong
      data-result={verdict}
      className="feedback-verdict verdict"
      data-correct={verdict === "Correct"}
    >
      <Mark aria-hidden size={17} />
      {verdict}
    </strong>
  );
}
