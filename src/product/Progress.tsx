"use client";
import { useEffect, useState } from "react";
import { Facilitator } from "@/design/components";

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
  return (
    <div className={large ? "stack task-progress" : "cl-row"}>
      <Facilitator thinking />
      <div className="group">
        <strong role="status">{label}…</strong>
        {seconds >= 5 && (
          <span className="small">
            {seconds}s
            {seconds >= 15
              ? " · Still working. You can leave this tab open."
              : ""}
          </span>
        )}
      </div>
    </div>
  );
}
