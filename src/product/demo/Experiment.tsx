import { useId, useState } from "react";
import { RotateCcw } from "lucide-react";
import { IconButton } from "@/design/components";

const balls = [
  { mass: 1, x: 66, tone: "var(--ocean)" },
  { mass: 3, x: 148, tone: "var(--honey)" },
];

// The preview shows only the starting positions. Once revealed, the marks
// sample the path at equal time intervals, including with motion disabled.
export function Experiment({
  upward = false,
  playback,
}: {
  upward?: boolean;
  playback?: { pending: boolean; replayLabel: string };
}) {
  const id = useId();
  const [run, setRun] = useState(0);
  const reveal = !!playback;
  const atTop = upward === reveal;
  return (
    <div className="demo-experiment" data-reveal={reveal}>
      <svg viewBox="0 0 214 144" aria-hidden>
        <defs>
          <radialGradient id={id + "shadow"}>
            <stop stopColor="var(--ink)" stopOpacity=".3" />
            <stop offset="1" stopColor="var(--ink)" stopOpacity="0" />
          </radialGradient>
          <pattern
            id={id + "floor"}
            patternUnits="userSpaceOnUse"
            width="6"
            height="6"
          >
            <path d="M0 6 6 0" stroke="var(--line-strong)" />
          </pattern>
        </defs>
        <path d="M8 136H206" stroke="var(--muted)" />
        <rect x="8" y="137" width="198" height="6" fill={`url(#${id}floor)`} />
        <path
          d="M12 42H202"
          stroke="var(--line-strong)"
          strokeDasharray="3 4"
        />
        {Array.from({ length: 11 }, (_, index) => (
          <path
            key={index}
            d={`M12 ${42 + index * 8}h${index % 5 === 0 ? 10 : 5}`}
            stroke="var(--line-strong)"
          />
        ))}
        {balls.map(({ mass, x, tone }) => (
          <g key={mass} transform={`translate(${x},0)`} color={tone}>
            <defs>
              <radialGradient id={id + mass} cx=".32" cy=".24" r=".78">
                <stop stopColor="#fff" />
                <stop
                  offset=".18"
                  stopColor="color-mix(in srgb,currentColor 46%,white)"
                />
                <stop offset=".6" stopColor="currentColor" />
                <stop
                  offset=".87"
                  stopColor="color-mix(in srgb,currentColor 62%,#09153b)"
                />
                <stop
                  offset="1"
                  stopColor="color-mix(in srgb,currentColor 72%,white)"
                />
              </radialGradient>
            </defs>
            <text
              x="0"
              y="15"
              textAnchor="middle"
              fill="var(--muted)"
              fontSize="14"
              fontWeight="560"
            >
              {mass} kg
            </text>
            <ellipse cy="135" rx="26" ry="4" fill={`url(#${id}shadow)`} />
            <path
              d="M0 42V122"
              stroke="var(--line-strong)"
              strokeDasharray="2 4"
            />
            {reveal &&
              [0, 1, 2, 3, 4, 5].map((t) => (
                <circle
                  key={t}
                  cy={42 + 80 * (t / 5) ** 2}
                  r="1.8"
                  fill="currentColor"
                />
              ))}
            <g
              key={run}
              className="demo-ball"
              data-up={upward}
              transform={atTop ? "translate(0,42)" : "translate(0,122)"}
            >
              <circle r="14" fill={`url(#${id + mass})`} />
              <circle r="13.5" fill="none" stroke="#ffffff59" />
            </g>
          </g>
        ))}
      </svg>
      {playback && !playback.pending && (
        <IconButton
          label={playback.replayLabel}
          variant="ghost"
          onClick={() => setRun((n) => n + 1)}
        >
          <RotateCcw size={17} />
        </IconButton>
      )}
    </div>
  );
}
