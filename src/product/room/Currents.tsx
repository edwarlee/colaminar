import { memo, useId } from "react";

export const Currents = memo(function Currents() {
  const id = useId();
  return (
    <svg
      className="chat-currents"
      viewBox="0 0 360 52"
      preserveAspectRatio="none"
      aria-hidden
    >
      <defs>
        <linearGradient id={id}>
          <stop stopColor="var(--mint)" />
          <stop offset=".33" stopColor="var(--sky)" />
          <stop offset=".57" stopColor="var(--accent)" />
          <stop offset=".81" stopColor="var(--iris)" />
          <stop offset="1" stopColor="var(--rose)" />
        </linearGradient>
      </defs>
      {[0, 1, 2].map((band) => (
        <g key={band} fill="none" stroke={"url(#" + id + ")"} strokeWidth=".85">
          {Array.from({ length: 6 }, (_, i) => {
            const n = band * 6 + i;
            return (
              <path
                key={i}
                opacity={0.22 + i * 0.083}
                d={`M-8 ${26 + n * 0.8} C60 ${-22 + n * 4} 96 ${75 - n * 3} 178 ${24 + n * 0.25} S282 ${62 - n * 5} 368 ${18 + n * 1.35}`}
              />
            );
          })}
        </g>
      ))}
    </svg>
  );
});
