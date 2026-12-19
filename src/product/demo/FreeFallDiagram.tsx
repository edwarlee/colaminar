// The two test masses start at the same height. The diagram leaves their
// subsequent motion open so the drawing never gives away the prediction.
export function FreeFallDiagram({ tossed }: { tossed: boolean }) {
  return (
    <svg className="mass-diagram" viewBox="0 0 140 100" fill="none" aria-hidden>
      {[36, 104].map((x, index) => (
        <g key={x} transform={`translate(${x} 0)`}>
          <g stroke="var(--muted)" opacity=".7">
            <path strokeDasharray="3 3" d="M0 3V76" />
            <path d={tossed ? "M-4 8L0 3L4 8" : "M-4 71L0 76L4 71"} />
          </g>
          <g transform="translate(0 40) rotate(-24)">
            <g stroke={index ? "#b95114" : "#354ed6"}>
              <circle r="24" fill={index ? "#ffd1a3" : "#cad5ff"} />
              <ellipse rx="10" ry="24" />
              <ellipse rx="19" ry="24" />
              <ellipse rx="24" ry="7" />
              <path d="M-20-13Q0 -2 20 -13M-20 13 Q0 24 20 13M0-24V24" />
            </g>
          </g>
          <text textAnchor="middle" y="96" fontSize="14" fill="var(--muted)">
            {index ? "3 kg" : "1 kg"}
          </text>
        </g>
      ))}
    </svg>
  );
}
