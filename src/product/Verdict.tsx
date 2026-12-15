import { Check, PencilLine, X, CircleDashed } from "lucide-react";
import type { Feedback } from "@/lib/contracts";
import { useI18n } from "./i18n";

export function Verdict({ verdict }: { verdict: Feedback["verdict"] }) {
  const { m } = useI18n();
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
      {m.verdicts[verdict]}
    </strong>
  );
}
