"use client";
import { useEffect, useState } from "react";
import { useI18n } from "./i18n";
import { Facilitator } from "@/design/components";

// Offset the crests across each ribbon so the two currents weave together.
function Currents() {
  return (
    <svg
      className="currents"
      viewBox="0 0 800 360"
      preserveAspectRatio="none"
      aria-hidden
    >
      {[0, 1].map((side) => (
        <g key={side}>
          {Array.from({ length: 19 }, (_, i) => (
            <path
              key={i}
              d={`M-160 ${50 + i * 8} C120 ${-90 + i * 7} 210 ${250 - i * 6} 420 ${88 + i * 2} S760 ${-16 + i * 9} 960 ${130 - i * 3}`}
              opacity={0.18 + i * 0.023}
            />
          ))}
        </g>
      ))}
    </svg>
  );
}

export function Progress({
  label,
  started,
  large = false,
}: {
  label: string;
  started?: number;
  large?: boolean;
}) {
  const [fallback] = useState(() => Date.now());
  const since = started ?? fallback;
  const elapsed = () => Math.max(0, Math.floor((Date.now() - since) / 1000));
  const [seconds, setSeconds] = useState(elapsed);
  useEffect(() => {
    setSeconds(elapsed());
    const timer = setInterval(() => setSeconds(elapsed()), 1000);
    return () => clearInterval(timer);
  }, [since]);
  const { m } = useI18n();
  // Pending jobs arrive from the room snapshot in English. Translate at the
  // point of display so a language change also updates an in-flight task.
  const jobs: Record<string, string> = {
    "Preparing the next problem": m.stage.preparingProblem,
    "Writing a new problem": m.stage.preparingProblem,
    "Reviewing answers": m.stage.reviewingAnswers,
    "Revisiting this concept": m.stage.revisiting,
    "Creating your session Memory": m.stage.creatingMemory,
  };
  return (
    <div className={large ? "problem-progress" : "cl-row"}>
      {large ? (
        <>
          <Currents />
          <span className="cl-orb" data-thinking="true" aria-hidden />
        </>
      ) : (
        <Facilitator thinking />
      )}
      <div className="group">
        <strong role="status">{jobs[label] ?? label}…</strong>
        {seconds >= 5 && (
          <span className="small">
            {seconds}s{seconds >= 15 && " · " + m.stage.stillWorking}
          </span>
        )}
      </div>
    </div>
  );
}
