import { Check } from "lucide-react";
import type { Phase } from "@/lib/contracts";
import { useI18n } from "../i18n";

const studyBeats: Phase[] = [
  "CONCEPT_INTRO",
  "DIAGNOSTIC_SUBMIT",
  "PEER_EXPLAIN",
  "COMPREHENSION_CHECK",
];

export function PhaseRail({
  phase: current,
  soloRoom = false,
  hasPeers = true,
}: {
  phase: Phase;
  soloRoom?: boolean;
  hasPeers?: boolean;
}) {
  const { m } = useI18n();
  const steps = studyBeats.filter((phase) => {
    if (soloRoom && phase === "CONCEPT_INTRO" && current !== phase)
      return false;
    return (
      phase !== "PEER_EXPLAIN" || (!soloRoom && hasPeers) || current === phase
    );
  });
  const activeIndex = steps.indexOf(current);
  if (activeIndex < 0) return null;
  return (
    <ul className="phase-rail" aria-label={m.stage.studyProgress}>
      {steps.map((beat, index) => {
        const state =
          index < activeIndex
            ? "done"
            : index === activeIndex
              ? "active"
              : "upcoming";
        return (
          <li
            key={beat}
            className="phase-step"
            data-state={state}
            aria-current={state === "active" ? "step" : undefined}
          >
            <span className="phase-step-num" aria-hidden>
              {state === "done" ? <Check size={11} /> : index + 1}
            </span>
            <span>
              {soloRoom && beat === "DIAGNOSTIC_SUBMIT"
                ? m.stage.answerStep
                : m.phases[beat]}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
