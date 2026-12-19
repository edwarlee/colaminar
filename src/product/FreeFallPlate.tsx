/* The cover of the two-question demo. Both masses are still at release. */
function Mass({ heavy }: { heavy?: boolean }) {
  const color = heavy ? "#9e4116" : "#20399a";
  return (
    <g transform={`translate(${heavy ? 367 : 180} 129)`}>
      <g className="mass">
        <g
          transform={`rotate(${heavy ? 25 : -26}) scale(.68)`}
          stroke={color}
          strokeWidth={1.45}
        >
          <circle r="100" fill={heavy ? "url(#apricot)" : "url(#cobalt)"} />
          <g fill="none" opacity=".83">
            {Array.from({ length: 9 }, (_, i) => {
              // Meridians projected orthographically onto the visible hemisphere.
              const x = 100 * Math.sin(((i - 4) * Math.PI) / 10);
              return x ? (
                <path
                  key={i}
                  d={`M0 -100 A${Math.abs(x)} 100 0 0 ${x > 0 ? 1 : 0} 0 100`}
                />
              ) : (
                <path key={i} d="M0 -100V100" />
              );
            })}
            {Array.from({ length: 11 }, (_, i) => {
              const y = 100 * Math.sin(((i - 5) * Math.PI) / 12);
              const w = Math.sqrt(10000 - y * y);
              return (
                <path
                  key={i}
                  d={`M${-w} ${y} q${w} ${w * w * 0.005} ${2 * w} 0`}
                />
              );
            })}
          </g>
        </g>
      </g>
      <path
        d={heavy ? "M64 -38l30 -30h33" : "M-64 -38l-30 -30h-33"}
        fill="none"
        stroke="currentColor"
      />
      <text
        x={heavy ? 112 : -110}
        y="-78"
        textAnchor="middle"
        fill="currentColor"
        fontSize="19"
        fontWeight="540"
      >
        {heavy ? "3 kg" : "1 kg"}
      </text>
    </g>
  );
}

export function FreeFallPlate() {
  return (
    <svg
      className="free-fall"
      aria-hidden="true"
      viewBox="0 0 550 350"
      fill="none"
    >
      <defs>
        <radialGradient id="apricot" cx=".27" cy=".2" r=".82">
          <stop stopColor="#ffebbd" />
          <stop offset=".68" stopColor="#ffad66" />
          <stop offset="1" stopColor="#f27539" />
        </radialGradient>
        <radialGradient id="cobalt" cx=".26" cy=".16" r=".9">
          <stop stopColor="#c6efff" />
          <stop offset=".65" stopColor="#719dff" />
          <stop offset="1" stopColor="#3759e0" />
        </radialGradient>
      </defs>
      <g stroke="currentColor" opacity=".8" strokeWidth="1.15">
        {[180, 367].map((x) => (
          <g key={x} transform={`translate(${x} 0)`}>
            <path d="M0 0V266" strokeDasharray="5 5" />
            <path d="M-6 258l6 9 6-9" />
          </g>
        ))}
        <path d="M34 129H516" strokeDasharray="2 5" opacity=".6" />
      </g>
      <Mass />
      <Mass heavy />
      {/* A section through the curved ground, engraved in the brand currents. */}
      <g stroke="currentColor" opacity=".75" strokeWidth=".95">
        {Array.from({ length: 24 }, (_, i) => (
          <path
            key={i}
            d={`M-60 ${262 + i * 5} C150 ${365 + i * 3} 305 ${212 + i * 7} 618 ${313 + i * 5}`}
          />
        ))}
      </g>
    </svg>
  );
}
